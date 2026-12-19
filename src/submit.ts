import type { Game } from "./game";
type Payload = {
  id: string;
  a: string;
  b: string;
  games: Game[];
  mutation: string;
};
export async function commit<T extends Payload>(
  data: T,
  send: (data: T) => Promise<unknown>,
  persist: (data: T) => void,
  clear: () => void,
) {
  persist(data);
  await send(data);
  clear();
}
