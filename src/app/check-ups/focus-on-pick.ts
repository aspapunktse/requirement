/** Set when a Check-up is picked in the list, so its heading takes focus once it has been rendered (#506). */
let picked = false;
export const markPicked = () => {
  picked = true;
};
export const takePicked = () => {
  const was = picked;
  picked = false;
  return was;
};
