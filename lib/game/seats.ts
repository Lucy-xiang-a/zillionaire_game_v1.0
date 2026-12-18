export const PAWN_COLORS = [
    { id: 'red', label: '红方', value: '#e95745' }, { id: 'green', label: '绿方', value: '#42956d' },
    { id: 'blue', label: '蓝方', value: '#4486da' }, { id: 'yellow', label: '黄方', value: '#e5b748' },
] as const;
export type PawnColor = typeof PAWN_COLORS[number]['id'];
