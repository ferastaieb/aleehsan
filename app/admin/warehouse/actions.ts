"use server";

import { operationContext } from "@/lib/accounting/context";
import { LedgerError, addEntry } from "@/lib/accounting/engine";
import { buildOperation } from "@/lib/accounting/operations";
import { loadLedger, loadWorkshop, updateLedger, updateWorkshop } from "@/lib/db";
import { todayInSyria } from "@/lib/employees";
import { formatWhole } from "@/lib/format";
import {
  equipmentName,
  nextId,
  readEquipment,
  unlistedEquipment,
  type EquipmentInput,
} from "@/lib/workshop";

import { adminAction } from "../adminAction";

export type NewEquipment = EquipmentInput & {
  /** Empty when the item is listed without touching the books. */
  price: string;
  pay: string;
  party: string;
  date: string;
};

export async function addEquipment(input: NewEquipment, key: string) {
  return adminAction(async () => {
    const item = { ...readEquipment(input), key: String(key).slice(0, 40) };
    if (!String(input.price).trim()) {
      await updateWorkshop((workshop) =>
        workshop.equipment.some((saved) => saved.key === item.key)
          ? workshop
          : {
              ...workshop,
              equipment: [...workshop.equipment, { ...item, id: nextId(workshop.equipment) }],
            },
      );
      return `أُضيف «${item.name}» إلى المستودع دون أي قيد محاسبي.`;
    }

    // The item and its entry are saved together or not at all.
    let entryId = 0;
    await updateLedger(async (ledger) => {
      const today = todayInSyria();
      const workshop = await loadWorkshop();
      const saved = workshop.equipment.find((other) => other.key === item.key);
      if (saved) {
        entryId = saved.entry ?? 0;
        return { ledger };
      }
      const built = buildOperation(operationContext(ledger, [], today), "buy_equipment", {
        detail: item.qty > 1 ? `${item.name} (العدد ${formatWhole(item.qty)})` : item.name,
        amount: String(input.price),
        pay: String(input.pay),
        party: String(input.party).slice(0, 80),
        date: String(input.date),
      });
      if (built.draft.date > today) throw new LedgerError("التاريخ في المستقبل.");
      const { ledger: next, entry } = addEntry(ledger, built);
      entryId = entry.id;
      return {
        ledger: next,
        workshop: {
          ...workshop,
          equipment: [
            ...workshop.equipment,
            { ...item, id: nextId(workshop.equipment), entry: entry.id },
          ],
        },
      };
    });
    return `أُضيف «${item.name}» إلى المستودع، وسُجّل ثمنه في القيد رقم ${entryId}.`;
  });
}

export async function saveEquipment(id: number, input: EquipmentInput) {
  return adminAction(async () => {
    const edited = readEquipment(input);
    await updateWorkshop((workshop) => {
      if (!workshop.equipment.some((item) => item.id === id)) {
        throw new LedgerError("هذه المعدّة حُذفت من القائمة.");
      }
      return {
        ...workshop,
        equipment: workshop.equipment.map((item) =>
          item.id === id ? { ...item, ...edited } : item,
        ),
      };
    });
    return `حُفظ «${edited.name}».`;
  });
}

export async function deleteEquipment(id: number) {
  return adminAction(async () => {
    await updateWorkshop((workshop) => ({
      ...workshop,
      equipment: workshop.equipment.filter((item) => item.id !== id),
    }));
    return "حُذفت من القائمة. لم تتغير الحسابات.";
  });
}

/** Lists what the books already bought; nothing is recorded again. */
export async function importEquipment() {
  return adminAction(async () => {
    const ledger = await loadLedger();
    let count = 0;
    await updateWorkshop((workshop) => {
      const missing = unlistedEquipment(ledger, workshop.equipment);
      count = missing.length;
      const first = nextId(workshop.equipment);
      return {
        ...workshop,
        equipment: [
          ...workshop.equipment,
          ...missing.map((entry, index) => ({
            id: first + index,
            name: equipmentName(entry),
            qty: 1,
            note: "",
            entry: entry.id,
          })),
        ],
      };
    });
    return `أُضيفت المعدات المسجّلة في الدفتر، وعددها ${formatWhole(count)}، دون أي قيد جديد.`;
  });
}
