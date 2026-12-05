export function futuresBody(rows) {
  if (!Array.isArray(rows)) return rows;
  return { success: true, code: 0, data: {
    time: rows.map(r=>r[0]/1000), open: rows.map(r=>r[1]), high: rows.map(r=>r[2]),
    low: rows.map(r=>r[3]), close: rows.map(r=>r[4]), vol: rows.map(r=>r[5]),
  }};
}
export const futureContract = symbol => ({symbol,state:0,futureType:1,quoteCoin:'USDT',settleCoin:'USDT',apiAllowed:false});
