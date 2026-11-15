'use client'

import type { RefObject } from 'react';
import { FONT_LABELS, INK, SHAPE_FONT_PX } from '@/lib/utils/boardShapes';
import { BOARD_ROLES, applyRole } from '@/lib/utils/boardPresets';
import type { DrawObj, LineObj, ShapeObj, TextObj, VectorObj } from '@/lib/utils/slideBoard';

export type BoardEdit = (change: (o: DrawObj) => DrawObj, final: boolean) => void;

const hex = (value: string | undefined, fallback: string) => (value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback);
const FIELD = 'h-7 rounded-md border border-gray-300 bg-white px-1.5 text-sm text-black focus:outline-none focus:border-blue-500';
const LABEL = 'flex items-center gap-1 text-xs text-gray-500 whitespace-nowrap';

function Num({ label, title, value, min, max, step = 1, onChange }: {
    label: string; title?: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
    return (
        <label className={LABEL} title={title}>
            {label}
            <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={Math.round(value * 100) / 100}
                onChange={(e) => {
                    const next = Number(e.target.value);
                    if (e.target.value.trim() && Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next)));
                }}
                className={`${FIELD} w-14 tabular-nums`}
            />
        </label>
    );
}

function Tint({ label, title, value, fallback, onChange, onClear }: {
    label: string; title?: string; value: string | undefined; fallback: string; onChange: (value: string) => void; onClear?: () => void;
}) {
    return (
        <span className={LABEL} title={title}>
            {label}
            <input
                type="color"
                aria-label={label}
                value={hex(value, fallback)}
                onChange={(e) => onChange(e.target.value)}
                className={`h-7 w-7 cursor-pointer rounded border border-gray-300 bg-white ${value ? '' : 'opacity-40'}`}
            />
            {onClear && (
                <button
                    type="button"
                    aria-pressed={!value}
                    onClick={onClear}
                    title="Убрать"
                    className={`h-7 rounded-md border px-1.5 text-xs ${value ? 'border-gray-300 bg-white text-gray-600 hover:bg-gray-100' : 'border-gray-800 bg-gray-800 text-white'}`}
                >
                    нет
                </button>
            )}
        </span>
    );
}

function FontSelect({ value, onChange }: { value: string | undefined; onChange: (font: string) => void }) {
    return (
        <label className={LABEL}>
            Шрифт
            <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} className={FIELD}>
                {FONT_LABELS.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
            </select>
        </label>
    );
}

const GROUP = 'flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white px-2 py-1';

export default function BoardProps({ selected, onEdit, textRef }: {
    selected: DrawObj[];
    onEdit: BoardEdit;
    textRef: RefObject<HTMLTextAreaElement | null>;
}) {
    const shapes = selected.filter((o): o is ShapeObj => o.type === 'shape');
    const lines = selected.filter((o): o is LineObj => o.type === 'line');
    const texts = selected.filter((o): o is TextObj => o.type === 'text');
    const vectors = selected.filter((o): o is VectorObj => o.type === 'vector');
    if (!shapes.length && !lines.length && !texts.length && !vectors.length) return null;

    const shape = shapes[0];
    const boxes = shapes.filter((o) => o.kind !== 'brace');
    const box = boxes[0];
    const line = lines[0];
    const vector = vectors.length === 1 && selected.length === 1 ? vectors[0] : null;

    const onShapes = (patch: Partial<ShapeObj>, final = false) => onEdit((o) => (o.type === 'shape' ? { ...o, ...patch } : o), final);
    const onBoxes = (patch: Partial<ShapeObj>, final = false) => onEdit((o) => (o.type === 'shape' && o.kind !== 'brace' ? { ...o, ...patch } : o), final);
    const onLines = (patch: Partial<LineObj>, final = false) => onEdit((o) => (o.type === 'line' ? { ...o, ...patch } : o), final);
    const onVectorPath = (index: number, patch: { stroke?: string; fill?: string }) => onEdit(
        (o) => (o.type === 'vector' ? { ...o, paths: o.paths.map((path, i) => (i === index ? { ...path, ...patch } : path)) } : o),
        false,
    );

    return (
        <div data-e2e="board-props" className="select-none flex flex-wrap items-center gap-2 px-2 py-1.5 border border-gray-200 rounded-lg bg-gray-50/95">
            {box && (
                <>
                    <div className={GROUP}>
                        <span className="text-xs text-gray-500">Роль</span>
                        {BOARD_ROLES.map((role) => (
                            <button
                                key={role.key}
                                type="button"
                                title={`${role.title}: цвет заливки, тени и заголовка`}
                                aria-label={role.title}
                                onClick={() => onEdit((o) => (o.type === 'shape' && o.kind !== 'brace' ? applyRole(o, role) : o), true)}
                                className="h-6 w-6 rounded-md border-2"
                                style={{ backgroundColor: role.fill, borderColor: role.shadow }}
                            />
                        ))}
                    </div>
                    <div className={GROUP}>
                        <Tint label="Заливка" value={box.fill} fallback="#ffffff" onChange={(fill) => onBoxes({ fill })} onClear={() => onBoxes({ fill: box.fill ? undefined : '#ffffff' }, true)} />
                        <Num label="Прозрачность" title="Непрозрачность в процентах" value={Math.round((box.opacity ?? 1) * 100)} min={5} max={100} step={5} onChange={(value) => onBoxes({ opacity: value / 100 })} />
                    </div>
                </>
            )}
            {shape && (
                <div className={GROUP}>
                    <Tint label="Контур" value={shape.stroke} fallback={INK} onChange={(stroke) => onShapes({ stroke })} onClear={shape.kind === 'brace' ? undefined : () => onShapes({ stroke: shape.stroke ? undefined : INK }, true)} />
                    <Num label="Толщина" value={shape.strokeWidth ?? 2} min={0.5} max={20} step={0.5} onChange={(strokeWidth) => onShapes({ strokeWidth })} />
                    {box?.kind === 'rect' && <Num label="Скругление" value={box.radius ?? 0} min={0} max={200} onChange={(radius) => onBoxes({ radius })} />}
                    <Num label="Поворот" title="Поворот в градусах" value={shape.rotation ?? 0} min={-360} max={360} step={15} onChange={(rotation) => onShapes({ rotation })} />
                </div>
            )}
            {box && (
                <>
                    <div className={GROUP}>
                        <Num label="Тень" title="Смещение тени; 0 — без тени" value={box.shadow ?? 0} min={0} max={40} onChange={(shadow) => onBoxes({ shadow })} />
                        <Tint label="" title="Цвет тени" value={box.shadowColor ?? INK} fallback={INK} onChange={(shadowColor) => onBoxes({ shadowColor })} />
                    </div>
                    <div className={GROUP}>
                        <label className={LABEL}>
                            Текст
                            <textarea
                                ref={textRef}
                                rows={1}
                                value={box.text ?? ''}
                                onChange={(e) => onBoxes({ text: e.target.value })}
                                placeholder="внутри фигуры"
                                title="Текст по центру фигуры. Enter — новая строка"
                                className={`${FIELD} h-7 w-36 resize-y py-0.5 leading-5`}
                            />
                        </label>
                        <FontSelect value={box.font} onChange={(font) => onBoxes({ font: font || undefined }, true)} />
                        <Num label="Размер" value={box.fontSize ?? SHAPE_FONT_PX} min={6} max={200} onChange={(fontSize) => onBoxes({ fontSize })} />
                        <Tint label="" title="Цвет текста" value={box.textColor ?? INK} fallback={INK} onChange={(textColor) => onBoxes({ textColor })} />
                        <label className={LABEL}>
                            <input type="checkbox" checked={box.bold !== false} onChange={(e) => onBoxes({ bold: e.target.checked }, true)} />
                            Ж
                        </label>
                    </div>
                    <div className={GROUP}>
                        <label className={LABEL}>
                            Заголовок
                            <input
                                type="text"
                                value={box.title ?? ''}
                                maxLength={80}
                                onChange={(e) => onBoxes({ title: e.target.value || undefined })}
                                placeholder="на верхнем крае"
                                className={`${FIELD} w-32`}
                            />
                        </label>
                    </div>
                </>
            )}
            {line && (
                <div className={GROUP}>
                    <Tint label="Линия" value={line.color} fallback={INK} onChange={(color) => onLines({ color })} />
                    <Num label="Толщина" value={line.width} min={0.5} max={40} step={0.5} onChange={(width) => onLines({ width })} />
                    <label className={LABEL}>
                        <input type="checkbox" checked={!!line.dash} onChange={(e) => onLines({ dash: e.target.checked || undefined }, true)} />
                        Пунктир
                    </label>
                </div>
            )}
            {texts.length > 0 && (
                <div className={GROUP}>
                    <FontSelect value={texts[0].font} onChange={(font) => onEdit((o) => (o.type === 'text' ? { ...o, font: font || undefined } : o), true)} />
                </div>
            )}
            {vectors.length > 0 && (
                <div className={GROUP}>
                    <span className="text-xs text-gray-500">Рисунок</span>
                    <Num
                        label="Толщина"
                        value={vectors[0].paths.find((path) => path.stroke)?.width ?? 1}
                        min={0.1}
                        max={60}
                        step={0.5}
                        onChange={(width) => onEdit((o) => (o.type === 'vector' ? { ...o, paths: o.paths.map((path) => (path.stroke ? { ...path, width } : path)) } : o), false)}
                    />
                    <Num label="Поворот" value={vectors[0].rotation ?? 0} min={-360} max={360} step={15} onChange={(rotation) => onEdit((o) => (o.type === 'vector' ? { ...o, rotation } : o), false)} />
                    {vector && vector.paths.length <= 16 && vector.paths.map((path, index) => (
                        <span key={index} className="flex items-center gap-0.5" title={`Часть ${index + 1}: линия и заливка`}>
                            {path.stroke && (
                                <input type="color" aria-label={`Линия части ${index + 1}`} value={hex(path.stroke, INK)} onChange={(e) => onVectorPath(index, { stroke: e.target.value })} className="h-6 w-5 cursor-pointer rounded border border-gray-300 bg-white" />
                            )}
                            {path.fill && (
                                <input type="color" aria-label={`Заливка части ${index + 1}`} value={hex(path.fill, '#ffffff')} onChange={(e) => onVectorPath(index, { fill: e.target.value })} className="h-6 w-5 cursor-pointer rounded-full border border-gray-300 bg-white" />
                            )}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
