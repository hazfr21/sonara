import {renderSong} from './music.js';
self.onmessage=({data:index})=>self.postMessage({index,blob:renderSong(index)});
