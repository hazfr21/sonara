// The included tracks are scores, rendered locally into standard PCM audio.
// Each step in a melody is an eighth note. Negative entries are rests.
const scores = [
  ['Afterglow', 'Solstice', 'Chillwave', 90, 50, [0,5,2,4,0,5,4,3], [9,-1,7,4,-1,2,4,-1,7,9,-1,11,9,-1,7,-1]],
  ['Midnight Run', 'Neon Vale', 'Synthwave', 116, 48, [5,3,0,4,5,3,2,4], [7,9,7,4,5,4,-1,2,0,4,-1,7,9,11,9,-1]],
  ['Stillwater', 'Mira Lane', 'Ambient', 72, 53, [3,0,5,4,3,2,1,0], [4,-1,-1,9,-1,-1,7,-1,2,-1,4,-1,-1,5,-1,-1]],
  ['Soft Focus', 'Elio North', 'Lo-fi', 84, 51, [1,2,5,0,3,2,1,4], [-1,4,7,-1,6,4,-1,2,-1,0,2,4,-1,7,4,-1]],
  ['Higher Ground', 'Atlas Field', 'Downtempo', 102, 55, [0,4,3,1,0,4,5,3], [2,4,-1,7,9,7,4,-1,5,4,2,-1,0,-1,2,-1]],
  ['Blue Hour', 'Sora', 'Ambient', 76, 49, [5,2,3,0,1,5,3,4], [7,-1,-1,4,2,-1,0,-1,9,-1,7,-1,4,-1,-1,-1]],
  ['Heat Haze', 'Solstice', 'Electronic', 108, 52, [1,3,0,5,3,4,0,0], [4,9,7,-1,9,11,9,-1,4,7,5,4,-1,2,4,2]],
  ['Daybreak', 'Mira Lane', 'Lo-fi', 80, 54, [0,2,3,4,5,4,3,1], [0,-1,2,4,7,-1,4,-1,9,-1,7,4,5,-1,2,-1]],
  ['Orbit', 'Neon Vale', 'Deep house', 120, 48, [5,5,1,3,5,4,3,2], [0,7,4,7,-1,5,9,5,0,7,4,7,-1,4,2,0]]
];

export const originals = scores.map(([title, artist, genre, bpm], i) => ({
  id: 's' + i, title, artist, genre, art: i, duration: 40 * 240 / bpm
}));

export function renderSong(index, rate = 22050) {
  const [, , genre, bpm, root, harmony, motif] = scores[index];
  const beat = 60 / bpm, length = Math.round(rate * originals[index].duration);
  const mix = new Float32Array(length);
  const tau = Math.PI * 2;
  const scale = [0,2,4,5,7,9,11];
  const hz = d => 440 * 2 ** ((root - 69 + scale[d % 7]) / 12 + Math.floor(d / 7));
  let seed = index + 1;
  const noise = () => ((seed = Math.imul(seed, 16807) >>> 0) / 2147483648 - 1);
  const ambient = genre === 'Ambient', dance = bpm >= 106;
  const table = Float32Array.from({length:8192}, (_,i) => Math.sin(i * tau / 8192));
  function note(start, beats, freq, level, voice) {
    const offset = Math.round(start * rate * beat);
    const n = Math.min(length - offset, Math.round(beats * beat * rate));
    const attack = rate * (voice === 'pad' ? .22 : .012);
    const step = freq * 8192 / rate, detune = step * (1.002 + index * .00016);
    const decay = Math.exp(-4 / n);
    let env = 1, a = 0, b = 0;
    for (let i = 0; i < n; i++, a += step, b += detune) {
      const edge = Math.min(1, i/attack, (n-i)/(rate*.08));
      let sample = table[a & 8191];
      if (voice === 'pad') {
        sample = (sample + table[b & 8191] + .28 * table[(a*2) & 8191]) * .52;
        sample *= Math.min(1, 3*(1-i/n));
      } else if (voice === 'bass') {
        sample = (sample + .26 * table[(2*a) & 8191]) * (.3 + .7*env);
      } else {
        sample = (sample + (.22 + index*.023)*env*table[(2*b) & 8191]
          + .15*env*env*table[(3*a) & 8191]) * env;
      }
      mix[offset+i] += sample * level * edge;
      env *= decay;
    }
  }
  function drum(t, kind, gain) {
    const at = Math.round(t * beat * rate);
    let last = 0;
    for (let i=0; i<rate*.4 && at+i<length; i++) {
      const s = i/rate, white = noise();
      let v;
      if (kind === 'kick') v = Math.sin(tau * (48*s + 2.6*(1-Math.exp(-47*s)))) * Math.exp(-13*s);
      if (kind === 'snare') v = (.6*white + .4*Math.sin(tau*185*s)) * Math.exp(-23*s);
      if (kind === 'hat') v = (white-last)*Math.exp(-78*s);
      mix[at+i] += v * gain * Math.min(1, i/16);
      last = white;
    }
  }
  for (let bar=0; bar<40; bar++) {
    const t=bar*4, chord=harmony[bar%8], bridge=bar>=24 && bar<28;
    for (const degree of [chord,chord+2,chord+4,chord+6]) {
      note(t, 5.5, hz(degree), ambient ? .083 : .058, 'pad');
    }
    if (bar>=2 && bar<38) {
      const f = hz(chord)/2;
      if (dance && !bridge) {
        for (let k=0;k<4;k++) note(t+k+.38,.56,f,.18,'bass');
      } else note(t,3.85,f,.16,'bass');
    }
    if (bar<38) for (let k=0;k<8;k++) {
      const slot = (bar%2)*8+k, step = motif[slot];
      const swing = genre==='Lo-fi' && k%2 ? .055 : 0;
      const when = t+k/2+swing;
      if (step>=0 && (!bridge || k%4===0)) {
        const rise = bar>=16 && bar<24 ? 2 : bar>=28 && bar<36 ? 7 : 0;
        const pitch = hz(step + rise + 7) / (step+rise>13 ? 2 : 1);
        note(when, ambient ? 3.6 : 1.85, pitch, .13+noise()*.016, 'keys');
        note(when+.75,1.6,pitch,.043,'keys');
        note(when+1.5,1.4,pitch,.019,'keys');
      }
      if (bar>=8 && bar<36 && !bridge && (k+index)%2===0) {
        note(when, 1.35, hz(chord + [0,2,4,6][(bar+(k>>1))%4]+7),.055,'keys');
      }
      if (ambient || bar<4 || bar>=36 || bridge) continue;
      if (k%4===0 || (dance && k%2===0) || (bar%4===3 && k===5)) drum(when,'kick',.32);
      if (k%4===2) drum(when,'snare',.125);
      if (bar>=8 && (k%2 || dance)) drum(when,'hat',k%2?.067:.034);
    }
  }
  // A pair of short, diffuse echoes and a soft limiter, with a quiet tail.
  const bytes = new ArrayBuffer(44+length*2);
  const data = new DataView(bytes);
  const tag = (pos, str) => [...str].forEach((ch,i)=>data.setUint8(pos+i,ch.charCodeAt(0)));
  tag(0,'RIFF'); data.setUint32(4,36+length*2,true); tag(8,'WAVEfmt ');
  data.setUint32(16,16,true); data.setUint16(20,1,true); data.setUint16(22,1,true);
  data.setUint32(24,rate,true); data.setUint32(28,rate*2,true);
  data.setUint16(32,2,true); data.setUint16(34,16,true);
  tag(36,'data'); data.setUint32(40,length*2,true);
  const left = Math.round(rate*.183), right = Math.round(rate*.257);
  for (let i=0; i<length; i++) {
    if (i>=left) mix[i] += .124*mix[i-left];
    if (i>=right) mix[i] += .097*mix[i-right];
    const fade = Math.min(1,i/(rate*.06),(length-1-i)/(rate*beat*5));
    data.setInt16(44+2*i, 30300 * Math.tanh(mix[i]*1.38) * fade, true);
  }
  return new Blob([bytes], {type:'audio/wav'});
}
