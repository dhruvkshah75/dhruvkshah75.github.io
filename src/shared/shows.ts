/** What the drawing of each project shows, for people who do not see it. */
export const SHOWS: Record<string, string> = {
  taskflow: 'Tasks come down a lane to three small robots. One works and two sleep. As the queue grows, they wake up. One breaks down, its task goes back into the queue, and another robot finishes it.',
  latentzip: 'A photo crumbles into pixels that fill three jars: a full one for JPEG, less for WebP, and least for .lz. The .lz jar opens and its pixels become the same picture again.',
  oxidrop: 'A file leaves a laptop in pieces, crosses the air and is put together again on a phone.',
  groundtruth: 'An agent follows a route on its map. Under its lens it sees that the bridge on the map is really gone. It crosses the bridge out, plans a new route over another one, and arrives.',
  cfast: 'Test cases run side by side. Each ends in pass or fail, with its time and memory.',
  droptray: 'Files are dropped into a small tray. The window behind it changes, and one file is dragged out of the tray again.',
  pageparse: 'A light moves down a scanned page. Its heading, text and table come out as a tidy document on the other side.',
}
