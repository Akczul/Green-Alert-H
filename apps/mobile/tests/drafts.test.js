import { createDraftStore } from "../src/drafts";
function fixture() {
  const data = new Map();
  let clock = 1;
  return {
    data,
    tick: () => {
      clock += 86400001;
    },
    store: createDraftStore(
      {
        getItemAsync: async (k) => data.get(k),
        setItemAsync: async (k, v) => {
          data.set(k, v);
        },
        deleteItemAsync: async (k) => data.delete(k),
      },
      () => clock,
    ),
  };
}
test("borradores privados separados por servidor y cuenta, con caducidad", async () => {
  const f = fixture();
  await f.store.save("https://a|1", { titulo: "Uno" }, []);
  await f.store.save("https://a|2", { titulo: "Dos" }, []);
  expect((await f.store.read("https://a|1")).form.titulo).toBe("Uno");
  expect(await f.store.read("https://b|1")).toBeNull();
  f.tick();
  expect(await f.store.read("https://a|1")).toBeNull();
});
test("la coincidencia exacta de ámbito impide reutilizar un registro alterado", async () => {
  const f = fixture();
  await f.store.save("a|1", {}, []);
  const key = [...f.data.keys()][0];
  const raw = JSON.parse(f.data.get(key));
  raw.scope = "b|2";
  f.data.set(key, JSON.stringify(raw));
  expect(await f.store.read("a|1")).toBeNull();
});
test("guardar y descartar se serializan; no reaparece un borrador eliminado", async () => {
  const f = fixture();
  await Promise.all([
    f.store.save("a|1", { titulo: "A" }, []),
    f.store.save("a|1", { titulo: "B" }, []),
    f.store.clear("a|1"),
  ]);
  expect(await f.store.read("a|1")).toBeNull();
});

test("capturas conservan propietario, finalidad y caducidad; un resultado viejo no borra el intento nuevo", async () => {
  const f = fixture(),
    a = await f.store.beginCapture("servidor|A", "report");
  expect(await f.store.readCapture()).toEqual(a);
  const b = await f.store.beginCapture("servidor|B", "avatar");
  await f.store.finishCapture(a);
  expect(await f.store.readCapture()).toEqual(b);
  await f.store.finishCapture(b);
  expect(await f.store.readCapture()).toBeNull();
  await f.store.beginCapture("servidor|B", "report");
  f.tick();
  expect(await f.store.readCapture()).toBeNull();
  await expect(f.store.beginCapture(null)).rejects.toThrow(/sesión/);
});
