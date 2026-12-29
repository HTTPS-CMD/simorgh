/** Place of an item in a staggered list, for the `enter` utility: `<li className="enter" style={order(i)}>`. CSS only, so it also runs on server-rendered pages before any script. */
export const order = (i: number) => ({ "--i": i }) as React.CSSProperties;
