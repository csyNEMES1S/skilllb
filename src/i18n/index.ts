// Bileşenler metinleri buradan alır: `const tr = useMetinler()`.
import { useDepo } from "../state/depo";
import { metinlerAl, type Dil } from "./diller";
import type { Metinler } from "./tr";

export { DILLER, dilMi, metinlerAl, varsayilanDil, type Dil } from "./diller";
export { hataMetni, type Metinler } from "./tr";

/** Depodaki `dil` değerine göre metinler (dil değişince bileşen yeniden çizilir). */
export function useMetinler(): Metinler {
  return metinlerAl(useDepo((d) => d.dil));
}

export function useDil(): Dil {
  return useDepo((d) => d.dil);
}

/** Bileşen dışında (eylemler, yardımcılar) o anki dilin metinleri. */
export function metinler(): Metinler {
  return metinlerAl(useDepo.getState().dil);
}
