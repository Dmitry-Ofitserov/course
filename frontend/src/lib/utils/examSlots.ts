export interface ExamSlot {
    taskNumber: number;
    examNumber: number;
}

export function slotLabels(slots: ExamSlot[]): Record<number, string> {
    const totals = new Map<number, number>();
    for (const slot of slots) totals.set(slot.examNumber, (totals.get(slot.examNumber) ?? 0) + 1);
    const seen = new Map<number, number>();
    const labels: Record<number, string> = {};
    for (const slot of [...slots].sort((a, b) => a.taskNumber - b.taskNumber)) {
        const copy = (seen.get(slot.examNumber) ?? 0) + 1;
        seen.set(slot.examNumber, copy);
        labels[slot.taskNumber] = (totals.get(slot.examNumber) ?? 0) > 1 ? `${slot.examNumber}.${copy}` : String(slot.examNumber);
    }
    return labels;
}

export function formatExamPoints(points: number): string {
    return Number.isInteger(points) ? String(points) : points.toFixed(2).replace(/0+$/, '').replace('.', ',');
}
