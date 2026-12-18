import { beforeEach, describe, expect, it } from "vitest";
import { hashPassword, verifyPassword, DUMMY_HASH } from "@/lib/password";
import { clearFails, isBlocked, registerFail } from "@/lib/rate-limit";
import { isValidPlate, normalizePlate } from "@/lib/plate";
import { normalizeCode, pairingUrl } from "@/lib/pairing";
import { withValues } from "@/lib/forms";
import { getOrg } from "@/lib/org";

describe("senhas", () => {
  it("hash confere com a senha certa e não com a errada", async () => {
    const h = await hashPassword("uma-senha-forte");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("uma-senha-forte", h)).toBe(true);
    expect(await verifyPassword("outra-senha", h)).toBe(false);
  });
  it("mesma senha gera hashes diferentes (salt)", async () => {
    expect(await hashPassword("x".repeat(12))).not.toBe(await hashPassword("x".repeat(12)));
  });
  it("hash malformado ou dummy nunca valida", async () => {
    expect(await verifyPassword("qualquer", "lixo")).toBe(false);
    expect(await verifyPassword("qualquer", DUMMY_HASH)).toBe(false);
  });
});

describe("limite de tentativas", () => {
  const keys = ["email:t@t.t", "ip:9.9.9.9"];
  beforeEach(() => clearFails(keys));

  it("bloqueia na 5ª falha", () => {
    for (let i = 0; i < 4; i++) registerFail(keys);
    expect(isBlocked(keys)).toBeNull();
    registerFail(keys);
    expect(isBlocked(keys)).toBe(15);
  });
  it("bloqueio por e-mail vale mesmo trocando de IP", () => {
    for (let i = 0; i < 5; i++) registerFail(keys);
    expect(isBlocked(["email:t@t.t", "ip:1.1.1.1"])).not.toBeNull();
  });
  it("login certo zera o contador", () => {
    for (let i = 0; i < 5; i++) registerFail(keys);
    clearFails(keys);
    expect(isBlocked(keys)).toBeNull();
  });
});

describe("placas", () => {
  it.each([
    ["ABC1D23", true],
    ["abc-1d23", true],
    ["ABC1234", true],
    ["XYZ-99", false],
    ["1ABC234", false],
    ["", false],
  ])("%s → %s", (plate, ok) => expect(isValidPlate(plate)).toBe(ok));
  it("normaliza para maiúsculas sem hífen", () => expect(normalizePlate("qwe-4r56")).toBe("QWE4R56"));
});

describe("pareamento", () => {
  it("código digitado de qualquer jeito vira o mesmo", () => {
    expect(normalizeCode("5zbk gsmh")).toBe("5ZBKGSMH");
    expect(normalizeCode("5ZBK-GSMH")).toBe("5ZBKGSMH");
  });
  it("URL do QR usa o esquema do app e codifica o servidor", () => {
    const url = pairingUrl("https://frota.exemplo.sp.gov.br", "ABCD-1234");
    expect(url).toBe("frotamotorista://pair?server=https%3A%2F%2Ffrota.exemplo.sp.gov.br&code=ABCD-1234");
  });
});

describe("formulários", () => {
  it("devolve valores digitados, sem campos internos do Next ($ACTION_...)", () => {
    const fd = new FormData();
    fd.set("name", "Ambulância 03");
    fd.set("$ACTION_ID_abc", "x");
    const st = withValues({ error: "erro" }, fd);
    expect(st.values).toEqual({ name: "Ambulância 03" });
    expect(st.submittedAt).toBeTypeOf("number");
  });
});

describe("configuração do município", () => {
  it("sem configuração, usa o modo demonstração", () => {
    delete process.env.MAP_CENTER;
    delete process.env.ORG_CITY;
    delete process.env.ORG_NAME;
    const org = getOrg();
    expect(org.name).toContain("Demonstração");
    expect(org.mapCenter).toEqual([-23.5505, -46.6333]);
  });
  it("lê o município do .env", () => {
    process.env.ORG_NAME = "Prefeitura Municipal de Exemplo";
    process.env.MAP_CENTER = "-22.9,-47.06";
    expect(getOrg()).toMatchObject({ name: "Prefeitura Municipal de Exemplo", mapCenter: [-22.9, -47.06] });
    delete process.env.ORG_NAME;
    delete process.env.MAP_CENTER;
  });
  it("MAP_CENTER inválido cai no padrão em vez de quebrar o mapa", () => {
    process.env.MAP_CENTER = "abc,999";
    expect(getOrg().mapCenter).toEqual([-23.5505, -46.6333]);
    delete process.env.MAP_CENTER;
  });
});
