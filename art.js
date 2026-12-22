// Keep image URLs stable across library, queue and Media Session renders.
export function print(index, wide=false) {
  return new URL('./covers/'+index+(wide?'-wide':'')+'.webp',import.meta.url).href;
}
