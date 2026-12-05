// Sentinel trend rule: EMA 5 vs the Bollinger Bands middle line (SMA 20 of
// close) plus the MACD line (EMA 5 - EMA 24 of close) vs zero.
//   EMA above middle + MACD line above 0  -> Uptrend
//   EMA below middle + MACD line below 0  -> Downtrend
//   anything else                         -> No confirmed trend
// Only completed candles decide ("wait for timeframe closes").
export const DEFAULT_VERSION = 'sentinel-2026-12-ema-bb-macd-v1';
export const DEFAULT_PARAMETERS = Object.freeze({
    emaLength: 5, bbLength: 20, macdFast: 5, macdSlow: 24, warmup: 80,
});
export type StrategyParameters = {
    -readonly [K in keyof typeof DEFAULT_PARAMETERS]: (typeof DEFAULT_PARAMETERS)[K];
};
export type StrategyConfig = {
    version: string;
    name: string;
    parameters: StrategyParameters;
    publishedAt: number;
};
export const DEFAULT_NAME = 'Sentinel EMA · BB · MACD';
export const DEFAULT_STRATEGY: StrategyConfig = { version: DEFAULT_VERSION, name: DEFAULT_NAME, parameters: { ...DEFAULT_PARAMETERS }, publishedAt: 0 };
export const PARAMETER_GROUPS = [
    { name: 'EMA', description: 'Fast moving average of the close compared with the Bollinger middle line.', fields: [['emaLength', 'EMA length', 2, 100, 1]] },
    { name: 'Bollinger Bands middle line', description: 'Simple moving average of the close (the BB basis).', fields: [['bbLength', 'Length', 2, 200, 1]] },
    { name: 'MACD line', description: 'Fast EMA minus slow EMA of the close, compared with zero.', fields: [['macdFast', 'Fast length', 2, 100, 1], ['macdSlow', 'Slow length', 3, 200, 1]] },
    { name: 'Readiness', description: 'Completed candles needed before a reading counts.', fields: [['warmup', 'Minimum completed candles', 20, 600, 1]] },
] as const;
export function validateParameters(value: unknown): StrategyParameters {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Indicator settings are required.');
    const p = value as Record<string, unknown>;
    if (Object.keys(p).length !== Object.keys(DEFAULT_PARAMETERS).length || Object.keys(DEFAULT_PARAMETERS).some(k => !(k in p)))
        throw new Error('The indicator settings are incomplete.');
    for (const group of PARAMETER_GROUPS)
        for (const [key, label, min, max] of group.fields) {
            const n = p[key];
            if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max)
                throw new Error(`${label} must be a whole number between ${min} and ${max}.`);
        }
    const v = p as StrategyParameters;
    if (v.macdFast >= v.macdSlow)
        throw new Error('MACD fast length must be shorter than the slow length.');
    if (v.warmup < Math.max(v.macdSlow * 2, v.bbLength, v.emaLength * 2))
        throw new Error('Increase the minimum completed candles to cover the indicator lengths.');
    return { ...v };
}
