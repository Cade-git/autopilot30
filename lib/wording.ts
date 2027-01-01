/** "rice", "rice and beans", "rice, beans and corn". */
export const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** 1,650 */
export const num = (n: number) => n.toLocaleString("en-US");
