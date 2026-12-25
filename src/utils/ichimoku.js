// src/utils/ichimoku.js

/**
 * Tính toán mảng SMA (Simple Moving Average) cho trường dữ liệu bất kỳ.
 */
export function calculateSMA(data, period = 20, field = 'close') {
    const sma = [];
    for (let i = 0; i < data.length; i++) {
        if (i < period - 1) {
            sma.push({ time: data[i].time, value: null });
        } else {
            let sum = 0;
            for (let j = i - period + 1; j <= i; j++) {
                sum += data[j][field];
            }
            sma.push({ time: data[i].time, value: sum / period });
        }
    }
    return sma;
}
/**
 * Tính toán mảng Kijun-sen (Base Line) dựa trên chu kỳ.
 * Công thức: (Lowest Low + Highest High) / 2 trong `period` phiên gần nhất.
 */
export function calculateKijunSen(data, period = 129) {
    const kijun = [];
    
    for (let i = 0; i < data.length; i++) {
        if (i < period - 1) {
            kijun.push({ time: data[i].time, value: null });
            continue;
        }
        
        let highestHigh = -Infinity;
        let lowestLow = Infinity;
        
        for (let j = i - period + 1; j <= i; j++) {
            if (data[j].high > highestHigh) highestHigh = data[j].high;
            if (data[j].low < lowestLow) lowestLow = data[j].low;
        }
        
        kijun.push({ time: data[i].time, value: (highestHigh + lowestLow) / 2 });
    }
    
    return kijun;
}

/**
 * Tính toán toàn bộ hệ thống Ichimoku chuẩn (Tenkan 9, Kijun 26, Senkou A/B, Chikou).
 */
export function calculateFullIchimoku(data) {
    const tenkanPeriod = 9;
    const kijunPeriod = 17;
    const senkouBPeriod = 26;
    const displacement = 26;

    function highLow(start, end) {
        let hh = -Infinity, ll = Infinity;
        for (let i = start; i <= end; i++) {
            if (data[i].high > hh) hh = data[i].high;
            if (data[i].low < ll) ll = data[i].low;
        }
        return (hh + ll) / 2;
    }

    const tenkan = [];
    const kijun = [];
    const senkouA = [];
    const senkouB = [];
    const chikou = [];

    for (let i = 0; i < data.length; i++) {
        // Tenkan-sen (9)
        const tVal = i >= tenkanPeriod - 1 ? highLow(i - tenkanPeriod + 1, i) : null;
        tenkan.push({ time: data[i].time, value: tVal });

        // Kijun-sen (26)
        const kVal = i >= kijunPeriod - 1 ? highLow(i - kijunPeriod + 1, i) : null;
        kijun.push({ time: data[i].time, value: kVal });

        // Senkou Span B (52) — sẽ được dịch về phía trước 26 phiên
        const sbVal = i >= senkouBPeriod - 1 ? highLow(i - senkouBPeriod + 1, i) : null;
        senkouB.push(sbVal);

        // Chikou Span: giá đóng cửa hiện tại, lùi về sau 26 phiên
        if (i >= displacement) {
            chikou.push({ time: data[i - displacement].time, value: data[i].close });
        }
    }

    // Senkou Span A & B: dịch về phía trước 26 phiên (bao gồm cả các phiên tương lai)
    const senkouAFinal = [];
    const senkouBFinal = [];
    for (let i = 0; i < data.length; i++) {
        const tVal = tenkan[i].value;
        const kVal = kijun[i].value;
        const saVal = (tVal !== null && kVal !== null) ? (tVal + kVal) / 2 : null;
        
        let futureTime;
        if (i + displacement < data.length) {
            futureTime = data[i + displacement].time;
        } else {
            const diff = i + displacement - (data.length - 1);
            const lastItem = data[data.length - 1];
            if (typeof lastItem.time === 'number') {
                // Intraday (5M) hoặc dữ liệu timestamp dạng số
                let interval = 300; // mặc định 5 phút
                if (data.length >= 2) {
                    const firstTime = data[0].time;
                    const secondTime = data[1].time;
                    if (typeof firstTime === 'number' && typeof secondTime === 'number') {
                        interval = secondTime - firstTime;
                    }
                }
                futureTime = lastItem.time + diff * interval;
            } else if (typeof lastItem.time === 'string') {
                // Hàng ngày (Daily): chuỗi dạng YYYY-MM-DD
                const lastDate = new Date(lastItem.time);
                const nextDate = new Date(lastDate.getTime());
                let addedDays = 0;
                while (addedDays < diff) {
                    nextDate.setDate(nextDate.getDate() + 1);
                    const day = nextDate.getDay();
                    if (day !== 0 && day !== 6) { // bỏ qua thứ bảy, chủ nhật
                        addedDays++;
                    }
                }
                const yyyy = nextDate.getFullYear();
                const mm = String(nextDate.getMonth() + 1).padStart(2, '0');
                const dd = String(nextDate.getDate()).padStart(2, '0');
                futureTime = `${yyyy}-${mm}-${dd}`;
            }
        }

        if (futureTime !== undefined) {
            if (saVal !== null) senkouAFinal.push({ time: futureTime, value: saVal });
            if (senkouB[i] !== null && senkouB[i] !== undefined) {
                senkouBFinal.push({ time: futureTime, value: senkouB[i] });
            }
        }
    }

    return {
        tenkan: tenkan.filter(d => d.value !== null),
        kijun: kijun.filter(d => d.value !== null),
        senkouA: senkouAFinal,
        senkouB: senkouBFinal,
        chikou,
    };
}

/**
 * Phân tích và kiểm tra xem một mã chứng khoán có đạt điều kiện Điểm Mua hay không.
 * Điều kiện:
 * 1. Giá hiện tại nằm trên đường Kijun-sen 129.
 * 2. Khoảng cách từ giá hiện tại tới đường 129 không quá 15%.
 */
export function analyzeBuySignal(data) {
    const kijun129Data = calculateKijunSen(data, 129);
    
    // Cần tối thiểu 129 + 40 = 169 phiên để tính Kijun 129 và quét 40 phiên gần nhất
    if (data.length < 129 + 40) return { signal: 'WAIT', reason: 'Không đủ dữ liệu lịch sử để quét Kijun 129 trong 40 phiên.' };
    
    const lastPrice = data[data.length - 1].close;
    const lastKijunItem = kijun129Data[kijun129Data.length - 1];
    
    if (lastKijunItem.value === null) return { signal: 'WAIT', reason: 'Chưa đủ phiên vẽ Kijun 129.' };
    
    const currentKijun = lastKijunItem.value;
    
    const result = { kijun129: currentKijun };
    
    // Điều kiện 1: Giá hiện tại phải nằm trên đường Kijun 129
    if (lastPrice < currentKijun) {
        return { ...result, signal: 'WAIT', reason: 'Giá đang nằm dưới đường Kijun 129.' };
    }
    
    // Điều kiện 2: Khoảng cách từ giá tới Kijun 129 không quá 15% (tránh mua đuổi)
    const distancePercent = (lastPrice - currentKijun) / currentKijun;
    if (distancePercent > 0.15) {
        return { ...result, signal: 'WAIT', reason: 'Giá đã tăng quá xa đường Kijun 129.' };
    }
    
    // Điều kiện 3: Đường Kijun 129 trong 40 phiên gần nhất chỉ đi ngang hoặc đi lên (không giảm)
    const startIndex = kijun129Data.length - 40;
    for (let i = startIndex; i < kijun129Data.length; i++) {
        if (i > 0) {
            const prevVal = kijun129Data[i - 1].value;
            const currVal = kijun129Data[i].value;
            if (prevVal !== null && currVal !== null && currVal < prevVal) {
                return { ...result, signal: 'WAIT', reason: 'Đường Kijun 129 có xu hướng đi xuống trong 40 phiên gần nhất.' };
            }
        }
    }
    
    // Nếu pass tất cả
    return { ...result, signal: 'BUY', reason: 'Giá nằm sát vùng an toàn (Kijun 129).' };
}

/** Ngày của phiên hiện tại: ngày nến mới nhất trong toàn bộ các mã. */
export function getCurrentSessionDate(tickersData) {
    return Object.values(tickersData).reduce((max, d) => {
        const t = d?.[d.length - 1]?.time ?? '';
        return t > max ? t : max;
    }, '');
}

/** Mã có giao dịch ở phiên sessionDate với KL > minVolume (nến cuối ở ngày cũ hơn thì không tính). */
export function hasSessionVolume(data, sessionDate, minVolume) {
    const last = data[data.length - 1];
    return last?.time === sessionDate && last.volume > minVolume;
}

/**
 * Phân tích Vol Spike: phiên hiện tại (nến cuối) có KL >= threshold x MA20 và KL > minVolume hay không.
 * MA20 = trung bình volume của 20 phiên ngay TRƯỚC phiên hiện tại, khớp đường MA20 trên biểu đồ.
 *
 * @param {Array}  data      - Mảng [{time, open, high, low, close, volume}, ...]
 * @param {number} threshold - Ngưỡng tỷ lệ KL/MA20
 * @param {number} minVolume - KL phiên hiện tại phải lớn hơn mức này (cổ phiếu)
 * @returns {{ qualifies, ma20, volume, ratio, lastPrice, chgPct, lastDate }}
 */
export function analyzeVolSpike(data, threshold = 3, minVolume = 500_000) {
    if (data.length < 21) return { qualifies: false };

    const last = data[data.length - 1];
    const prev = data[data.length - 2];
    const ma20 = data.slice(-21, -1).reduce((sum, d) => sum + d.volume, 0) / 20;
    if (ma20 === 0) return { qualifies: false };

    const ratio = last.volume / ma20;
    if (ratio < threshold || last.volume <= minVolume) return { qualifies: false };

    const chgPct = prev.close !== 0 ? ((last.close - prev.close) / prev.close) * 100 : 0;

    return {
        qualifies: true,
        ma20,
        volume: last.volume,
        ratio,
        lastPrice: last.close,
        chgPct,
        lastDate: last.time,
    };
}
