import { describe, expect, it } from "vitest";

import {
  nameMatchRange,
  phoneMarkRange,
  firstName,
  isActive,
  matchesCustomer,
  relativeDate,
  rewardStatus,
  searchCustomers,
  phoneHighlight,
  splitPhone,
} from "./customer-ui";

const maria = {
  name: "María Fernanda López",
  phone: "+57 300 555 1000",
  email: "maria@correo.co",
};

describe("matchesCustomer", () => {
  it("encuentra por teléfono comparando solo dígitos", () => {
    expect(matchesCustomer("3005551000", maria)).toBe(true);
    expect(matchesCustomer("300 555", maria)).toBe(true);
    expect(matchesCustomer("+57 300-555", maria)).toBe(true);
    expect(matchesCustomer("1000", maria)).toBe(true);
    expect(matchesCustomer("3009", maria)).toBe(false);
  });

  it("con 1 a 4 dígitos busca dentro de los últimos 4, mientras se teclea", () => {
    const carlos = { name: "Carlos", phone: "+57 300 123 4507", email: null };
    for (const typed of ["4", "45", "450", "4507", "50", "07"]) {
      expect(matchesCustomer(typed, carlos)).toBe(true);
    }
    expect(matchesCustomer("3", carlos)).toBe(false);
    expect(matchesCustomer("123", carlos)).toBe(false);
    expect(matchesCustomer("1234", carlos)).toBe(false);
    expect(matchesCustomer("12345", carlos)).toBe(true);
  });

  it("encuentra por nombre sin importar tildes ni mayúsculas", () => {
    expect(matchesCustomer("maria", maria)).toBe(true);
    expect(matchesCustomer("LÓPEZ", maria)).toBe(true);
    expect(matchesCustomer("lopez fer", maria)).toBe(false);
  });

  it("encuentra por email y acepta vacío", () => {
    expect(matchesCustomer("correo.co", maria)).toBe(true);
    expect(matchesCustomer("   ", maria)).toBe(true);
  });

  it("no rompe con nombre o email nulos", () => {
    expect(
      matchesCustomer("ana", { name: null, phone: "3001", email: null }),
    ).toBe(false);
  });
});

describe("rewardStatus", () => {
  it("calcula lo que falta y el avance", () => {
    expect(rewardStatus(30, 100)).toEqual({
      canRedeem: false,
      missing: 70,
      percent: 30,
    });
  });
  it("marca canjeable al llegar o pasar el umbral", () => {
    expect(rewardStatus(100, 100)).toEqual({
      canRedeem: true,
      missing: 0,
      percent: 100,
    });
    expect(rewardStatus(250, 100).canRedeem).toBe(true);
  });
  it("tolera un umbral inválido", () => {
    expect(rewardStatus(10, 0).canRedeem).toBe(false);
  });
});

describe("firstName / isActive", () => {
  it("usa el primer nombre o un genérico", () => {
    expect(firstName("María Fernanda")).toBe("María");
    expect(firstName(null)).toBe("el cliente");
  });
  it("activo dentro de 30 días", () => {
    const now = Date.UTC(2026, 10, 24);
    expect(isActive(new Date(now - 29 * 86_400_000), new Date(0), now)).toBe(
      true,
    );
    expect(isActive(null, new Date(now - 31 * 86_400_000), now)).toBe(false);
  });
});

describe("sortByRecentActivity", () => {
  it("ordena por última visita (o alta) descendente sin mutar", async () => {
    const { sortByRecentActivity } = await import("./customer-ui");
    const mk = (id: string, last: number | null, joined: number) => ({
      id,
      membership: {
        lastActivityAt: last === null ? null : new Date(last),
        joinedAt: new Date(joined),
      },
    });
    const list = [mk("a", 10, 1), mk("b", null, 50), mk("c", 30, 2)];
    expect(sortByRecentActivity(list).map((c) => c.id)).toEqual([
      "b",
      "c",
      "a",
    ]);
    expect(list.map((c) => c.id)).toEqual(["a", "b", "c"]);
  });
});

describe("relativeDate con zona del comercio", () => {
  it("muestra la hora de Bogotá aunque el servidor esté en UTC", () => {
    const now = new Date("2026-11-25T20:00:00Z"); // 15:00 en Bogotá
    expect(
      relativeDate(new Date("2026-11-25T14:05:00Z"), now, "America/Bogota"),
    ).toBe("Hoy, 9:05 a. m.");
  });

  it('decide "Ayer" con el día de Bogotá', () => {
    const now = new Date("2026-11-25T06:00:00Z"); // 01:00 del 25 en Bogotá
    expect(
      relativeDate(new Date("2026-11-25T03:00:00Z"), now, "America/Bogota"),
    ).toBe("Ayer, 10:00 p. m.");
  });
});

describe("searchCustomers", () => {
  it("pone primero los números que terminan en los dígitos", () => {
    const list = [
      { name: "A", phone: "+57 300 451 0000", email: null },
      { name: "B", phone: "+57 310 000 4510", email: null },
      { name: "C", phone: "+57 320 999 1111", email: null },
    ];
    expect(searchCustomers(list, "45100").map((c) => c.name)).toEqual(["A"]);
    expect(searchCustomers(list, "4510").map((c) => c.name)).toEqual(["B"]);
    expect(searchCustomers(list, "1").map((c) => c.name)).toEqual(["C", "B"]);
    expect(searchCustomers(list, "0004510").map((c) => c.name)).toEqual(["B"]);
    const both = [
      list[0]!,
      { name: "D", phone: "+57 300 000 0451", email: null },
    ];
    expect(searchCustomers(both, "00451").map((c) => c.name)).toEqual([
      "D",
      "A",
    ]);
  });
});

describe("splitPhone", () => {
  it("agrupa un celular colombiano y separa los últimos 4", () => {
    expect(splitPhone("+573001234549")).toEqual({
      lead: "300 123 ",
      tail: "4549",
    });
    expect(splitPhone("3001234549")).toEqual({
      lead: "300 123 ",
      tail: "4549",
    });
  });
  it("deja otros formatos como vienen", () => {
    expect(splitPhone("+1 415 555 0100")).toEqual({
      lead: "+1 415 555 ",
      tail: "0100",
    });
    expect(splitPhone("123")).toEqual({ lead: "", tail: "123" });
  });
});

describe("phoneHighlight", () => {
  it("marca al final si termina así, si no donde aparece", () => {
    expect(phoneHighlight("4507", "07")).toEqual([2, 4]);
    expect(phoneHighlight("4507", "45")).toEqual([0, 2]);
    expect(phoneHighlight("4507", "9")).toBeNull();
    expect(phoneHighlight("4507", null)).toBeNull();
    expect(phoneHighlight("4507", "12345")).toBeNull();
  });
});

describe("relativeDate, formato propio", () => {
  it("mediodía, medianoche y fechas viejas iguales en todo navegador", () => {
    const now = new Date("2026-11-25T20:00:00Z");
    expect(
      relativeDate(new Date("2026-11-25T17:30:00Z"), now, "America/Bogota"),
    ).toBe("Hoy, 12:30 p. m.");
    expect(
      relativeDate(new Date("2026-11-25T05:10:00Z"), now, "America/Bogota"),
    ).toBe("Hoy, 12:10 a. m.");
    expect(
      relativeDate(new Date("2026-09-03T15:00:00Z"), now, "America/Bogota"),
    ).toBe("3 sep 2026");
    expect(
      relativeDate(new Date("2026-11-25T14:05:00Z"), now, "Mal/Zona"),
    ).toBe("Hoy, 9:05 a. m.");
  });
});

describe("nameMatchRange", () => {
  it("marca sin distinguir tildes ni mayúsculas", () => {
    expect(nameMatchRange("Valentina Ríos", "rios")).toEqual([10, 14]);
    expect(nameMatchRange("María", "MAR")).toEqual([0, 3]);
    expect(nameMatchRange("Ana", "luis")).toBeNull();
  });
});

describe("phoneMarkRange", () => {
  it("marca en los últimos 4 o en todo el número", () => {
    expect(phoneMarkRange("300 123 4507", "45")).toEqual([8, 10]);
    expect(phoneMarkRange("300 123 4507", "07")).toEqual([10, 12]);
    expect(phoneMarkRange("300 123 4507", "30012345")).toEqual([0, 10]);
    expect(phoneMarkRange("300 123 4507", "123")).toBeNull();
    expect(phoneMarkRange("300 123 4507", null)).toBeNull();
  });
});
