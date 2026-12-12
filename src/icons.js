'use strict';
const paths = {
  down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',arrow:'M4 12h16m-6-6 6 6-6 6',
  play:'M5.6 4.4A1.3 1.3 0 0 1 7.6 3.3l12 7.5a1.4 1.4 0 0 1 0 2.4l-12 7.5a1.3 1.3 0 0 1-2-1.1z',pause:'M5 4h5v16H5zm9 0h5v16h-5z',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6.8V12l3.7 2.2',
  film:'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2zM7.4 3v18m9.2-18v18M3 8h4m10 0h4M3 16h4m10 0h4M3 12h18',
  language:'M2 5h12m-6-3v3M4 9q3 5 7 7M12 5q-1 7-9 12M12 21l5-12 5 12m-8.5-4H21',
  grid:'M3 4q0-1 1-1h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1zM14 4q0-1 1-1h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1zM3 15q0-1 1-1h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1zM14 15q0-1 1-1h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1z',
  panel:'M2 5q0-2 2-2h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2zM15 3v18',
  book:'M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 5v15',
  download:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  export:'M12 15V3M7 8l5-5 5 5M5 11H4q-1 0-1 2v6q0 2 2 2h14q2 0 2-2v-6q0-2-2-2h-1',
  folder:'M3 7V5q0-2 2-2h5l3 3h6q2 0 2 2v10q0 2-2 2H5q-2 0-2-2zM3 10h18',
  size:'M8 4H4v4m0 8v4h4m8 0h4v-4m0-8V4h-4M8 9h8v6H8z',
  angle:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  move:'M3 12h18m-5-5 5 5-5 5M8 7l-5 5 5 5',
  sound:'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  muted:'M3 9h4l5-4v14l-5-4H3zM17 9l5 6m0-6-5 6',
  full:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  exit:'M8 4v5H3m18 0h-5V4M3 15h5v5m8 0v-5h5',plus:'M5 12h14M12 5v14',check:'m4.5 12 5 5 10-10',x:'m6 6 12 12M6 18 18 6',
  note:'M4 18V6q0-3 3-3h10q3 0 3 3v9q0 3-3 3H9l-5 3z',
  image:'M3 5q0-2 2-2h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2zM3 17l6-6 5 5 3-3 4 4M16 8a1.4 1.4 0 1 1-2.8 0 1.4 1.4 0 1 1 2.8 0',
  mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
  cc:'M2 6q0-2 2-2h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2zM10 10q-4-3-4 2t4 2M18 10q-4-3-4 2t4 2',
  edit:'M4 16l12-12q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  copy:'M9 11q0-2 2-2h8q2 0 2 2v8q0 2-2 2h-8q-2 0-2-2zM5 15q-2 0-2-2V5q0-2 2-2h8q2 0 2 2',
  more:'M5 12h.1M12 12h.1M19 12h.1',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 11v5M12 7.5v.2',
  lock:'M7 10V7a5 5 0 0 1 10 0v3M4 12q0-2 2-2h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2zM12 15v2',
  layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  board:'M3 9h18v10q0 2-2 2H5q-2 0-2-2zM3 9 2 5l18-3 1 4zM7 4l3 4m3-5 3 4'
};
function icon(name,sz=18) {
  const solid=name==='play'||name==='pause';
  return `<svg width="${sz}" height="${sz}" aria-hidden="true" viewBox="0 0 24 24" fill="${solid?'currentColor':'none'}" stroke="currentColor" stroke-width="${solid?0:name==='more'?4:1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
