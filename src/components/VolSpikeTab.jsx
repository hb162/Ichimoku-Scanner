import React, { useMemo, useState } from 'react';
import { analyzeVolSpike, getCurrentSessionDate } from '../utils/ichimoku';
import ChartWidget from './ChartWidget';
import LazyChart from './LazyChart';

const VIEW_BOARD = 'board';
const VIEW_TABLE = 'table';
const SPIKE_THRESHOLD = 3; // KL phiên hiện tại / MA20
const MIN_VOLUME = 500_000; // KL phiên hiện tại tối thiểu (cổ phiếu)

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmtPrice = (v) => Math.round(v).toLocaleString('vi-VN');
const fmtVolM  = (v) => {
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + 'M';
    if (v >= 1_000)     return (v / 1_000).toFixed(1) + 'K';
    return Math.round(v).toString();
};

// ── Badge tỷ lệ KL/MA20 ───────────────────────────────────────────────────────
function RatioBadge({ value }) {
    const color = value >= 3.0 ? '#00FF87'
                : value >= 2.0 ? '#FF8C00'
                : '#FFD700';
    return (
        <span style={{
            background: color + '22',
            color,
            border: `1px solid ${color}`,
            borderRadius: 12,
            padding: '2px 10px',
            fontSize: '0.82rem',
            fontWeight: 700,
            letterSpacing: '0.02em',
        }}>
            {value.toFixed(2)}x
        </span>
    );
}

// ── Ô KL với nền xanh nhẹ (đã vượt ngưỡng) ───────────────────────────────────
function VolCell({ value, ratio }) {
    const color = ratio >= 3.0 ? '#00FF87'
                : ratio >= 2.0 ? '#FF8C00'
                : '#FFD700';
    return (
        <span style={{
            background: color + '18',
            color: 'var(--text-primary)',
            borderRadius: 6,
            padding: '2px 8px',
            fontFamily: 'monospace',
            fontSize: '0.88rem',
            borderLeft: `2px solid ${color}`,
        }}>
            {fmtVolM(value)}
        </span>
    );
}

// ── Board Card ───────────────────────────────────────────────────────────────
function VolSpikeCard({ r, tickersData, toggles, onExpand }) {
    const isUp = r.chgPct >= 0;
    const chgColor = isUp ? '#00FF87' : '#FF3366';
    const ratioColor = r.ratio >= 3.0 ? '#00FF87' : r.ratio >= 2.0 ? '#FF8C00' : '#FFD700';
    return (
        <div className="glass-panel" style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h2 style={{ margin: 0, color: '#fff', fontSize: '1.5rem' }}>{r.ticker}</h2>
                        <button style={expandBtnStyle} onClick={() => onExpand(r.ticker)} title="Phóng to biểu đồ">⛶</button>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                        <span style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', fontFamily: 'monospace' }}>
                            {fmtPrice(r.lastPrice)}
                        </span>
                        <span style={{ color: chgColor, fontSize: '0.95rem', fontWeight: 600 }}>
                            {isUp ? '+' : ''}{r.chgPct.toFixed(2)}%
                        </span>
                    </div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <span style={{
                        background: ratioColor + '22', color: ratioColor,
                        border: `1px solid ${ratioColor}`,
                        borderRadius: 12, padding: '3px 10px',
                        fontSize: '0.82rem', fontWeight: 700,
                    }}>{r.ratio.toFixed(2)}x MA20</span>
                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
                        KL {fmtVolM(r.volume)} / MA20 {fmtVolM(r.ma20)}
                    </span>
                </div>
            </div>
            <div style={{ borderRadius: 8, overflow: 'hidden', marginTop: 4 }}>
                <LazyChart data={tickersData[r.ticker]} toggles={toggles} />
            </div>
        </div>
    );
}

// ── Component chính ───────────────────────────────────────────────────────────────
export default function VolSpikeTab({ tickersData, toggles }) {
    const [view, setView] = useState(VIEW_BOARD);
    const [expandedTicker, setExpandedTicker] = useState(null);
    const [sortKey, setSortKey]   = useState('ratio');
    const [sortDir, setSortDir]   = useState(-1); // -1 = desc (mặc định: ratio cao nhất lên đầu)

    // ── Tính toán danh sách ──────────────────────────────────────────────────
    const results = useMemo(() => {
        const out = [];
        // Bỏ mã không có giao dịch ở phiên hiện tại: nến cuối của chúng thuộc một ngày cũ
        const currentDate = getCurrentSessionDate(tickersData);
        for (const [ticker, data] of Object.entries(tickersData)) {
            if (!data) continue;
            const res = analyzeVolSpike(data, SPIKE_THRESHOLD, MIN_VOLUME);
            if (!res.qualifies || res.lastDate !== currentDate) continue;
            out.push({ ticker, ...res });
        }
        return out.sort((a, b) => {
            const va = a[sortKey], vb = b[sortKey];
            if (typeof va === 'string') return va.localeCompare(vb) * sortDir;
            return (va - vb) * sortDir;
        });
    }, [tickersData, sortKey, sortDir]);

    function handleSort(key) {
        if (sortKey === key) setSortDir(d => d * -1);
        else { setSortKey(key); setSortDir(-1); }
    }

    function Th({ col, label, title }) {
        const active = sortKey === col;
        return (
            <th
                onClick={() => handleSort(col)}
                title={title}
                style={{
                    ...thStyle,
                    color: active ? '#00FF87' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    userSelect: 'none',
                    whiteSpace: 'nowrap',
                }}
            >
                {label}{active ? (sortDir === -1 ? ' ↓' : ' ↑') : ''}
            </th>
        );
    }

    return (
        <div>
            {/* ── Banner ──────────────────────────────────────────────────── */}
            <div style={bannerStyle}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: '1.4rem' }}>📊</span>
                    <div>
                        <div style={{ color: '#fff', fontWeight: 700, fontSize: '1rem' }}>
                            KL phiên hiện tại &nbsp;≥&nbsp; {SPIKE_THRESHOLD}× MA20 &nbsp;và&nbsp; &gt; {MIN_VOLUME / 1000}K
                        </div>
                        <div style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginTop: 2 }}>
                            Lọc mã có phiên tăng vọt khối lượng — MA20 tính từ 20 phiên trước phiên hiện tại
                        </div>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={badgeCountStyle}>{results.length} mã</div>
                    <div style={viewToggleStyle}>
                        <button
                            style={{ ...viewBtnStyle, ...(view === VIEW_BOARD ? viewBtnActiveStyle : {}) }}
                            onClick={() => setView(VIEW_BOARD)}
                            title="Chế độ Board"
                        >⊞ Board</button>
                        <button
                            style={{ ...viewBtnStyle, ...(view === VIEW_TABLE ? viewBtnActiveStyle : {}) }}
                            onClick={() => setView(VIEW_TABLE)}
                            title="Chế độ Bảng"
                        >☰ Bảng</button>
                    </div>
                </div>
            </div>

            {/* ── Nội dung ─────────────────────────────────────────────── */}
            {results.length === 0 ? (
                <div style={emptyStyle}>
                    ✅ Không có mã nào thỏa điều kiện trong dữ liệu hiện tại.
                </div>
            ) : view === VIEW_BOARD ? (
                /* ── Board view ── */
                <div style={gridStyle}>
                    {results.map(r => (
                        <VolSpikeCard
                            key={r.ticker}
                            r={r}
                            tickersData={tickersData}
                            toggles={toggles}
                            onExpand={setExpandedTicker}
                        />
                    ))}
                </div>
            ) : (
                /* ── Table view ── */
                <div style={tableWrapper}>
                    <table style={tableStyle}>
                        <thead>
                            <tr>
                                <Th col="ticker"   label="Mã"        title="Mã chứng khoán" />
                                <Th col="lastPrice" label="Giá"      title="Giá đóng cửa phiên gần nhất" />
                                <Th col="chgPct"   label="Thay đổi"  title="% thay đổi so với phiên trước" />
                                <Th col="volume"   label="KL"        title="Khối lượng phiên hiện tại" />
                                <Th col="ma20"     label="MA20 KL"   title="Trung bình KL 20 phiên trước" />
                                <Th col="ratio"    label="KL/MA20"   title="Khối lượng phiên hiện tại / MA20" />
                                <Th col="lastDate" label="Ngày"      title="Ngày phiên gần nhất" />
                                <th style={thStyle} />
                            </tr>
                        </thead>
                        <tbody>
                            {results.map((r, i) => {
                                const isUp      = r.chgPct >= 0;
                                const chgColor  = isUp ? '#00FF87' : '#FF3366';
                                const isExpanded = expandedTicker === r.ticker;
                                const rowBg     = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'transparent';

                                return (
                                    <React.Fragment key={r.ticker}>
                                        <tr
                                            style={{
                                                background: isExpanded ? 'rgba(0,255,135,0.05)' : rowBg,
                                                transition: 'background .2s',
                                            }}
                                            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                                            onMouseLeave={e => e.currentTarget.style.background = isExpanded ? 'rgba(0,255,135,0.05)' : rowBg}
                                        >
                                            {/* Mã */}
                                            <td style={{ ...tdStyle, fontWeight: 700, color: '#fff', fontSize: '1rem' }}>
                                                {r.ticker}
                                            </td>

                                            {/* Giá */}
                                            <td style={{ ...tdStyle, fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                                                {fmtPrice(r.lastPrice)}
                                            </td>

                                            {/* Thay đổi */}
                                            <td style={{ ...tdStyle, color: chgColor, fontWeight: 600 }}>
                                                {isUp ? '+' : ''}{r.chgPct.toFixed(2)}%
                                            </td>

                                            {/* KL */}
                                            <td style={tdStyle}>
                                                <VolCell value={r.volume} ratio={r.ratio} />
                                            </td>

                                            {/* MA20 KL */}
                                            <td style={{ ...tdStyle, fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                                                {fmtVolM(r.ma20)}
                                            </td>

                                            {/* KL/MA20 */}
                                            <td style={tdStyle}>
                                                <RatioBadge value={r.ratio} />
                                            </td>

                                            {/* Ngày */}
                                            <td style={{ ...tdStyle, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                                                {r.lastDate}
                                            </td>

                                            {/* Expand */}
                                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                <button
                                                    style={expandBtnStyle}
                                                    onClick={() => setExpandedTicker(isExpanded ? null : r.ticker)}
                                                    title={isExpanded ? 'Thu gọn' : 'Xem biểu đồ'}
                                                >
                                                    {isExpanded ? '▲' : '▼'}
                                                </button>
                                            </td>
                                        </tr>

                                        {/* ── Inline chart ─────────────────── */}
                                        {isExpanded && (
                                            <tr>
                                                <td colSpan={8} style={{ padding: '0 12px 16px', background: 'rgba(0,255,135,0.03)' }}>
                                                    <div style={{
                                                        borderRadius: 10,
                                                        overflow: 'hidden',
                                                        border: '1px solid rgba(0,255,135,0.15)',
                                                        marginTop: 6,
                                                    }}>
                                                        <ChartWidget
                                                            data={tickersData[r.ticker]}
                                                            height={300}
                                                            toggles={toggles}
                                                        />
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {/* ── Modal phóng to (Board mode) ──────────────────────────── */}
            {expandedTicker && view === VIEW_BOARD && (
                <div style={modalOverlayStyle} onClick={() => setExpandedTicker(null)}>
                    <div style={modalContentStyle} onClick={e => e.stopPropagation()}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, color: '#fff' }}>
                            <h2 style={{ margin: 0 }}>{expandedTicker} – Biểu đồ chi tiết</h2>
                            <button style={{ background: 'transparent', border: 'none', color: '#fff', fontSize: '1.5rem', cursor: 'pointer' }} onClick={() => setExpandedTicker(null)}>✕</button>
                        </div>
                        <ChartWidget data={tickersData[expandedTicker]} height={500} toggles={toggles} />
                    </div>
                </div>
            )}
        </div>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const gridStyle = {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))',
    gap: '25px',
};

const cardStyle = {
    padding: '20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    transition: 'all 0.3s ease',
};

const viewToggleStyle = {
    display: 'flex',
    border: '1px solid var(--border-color)',
    borderRadius: 8,
    overflow: 'hidden',
};

const viewBtnStyle = {
    background: 'transparent',
    border: 'none',
    color: 'var(--text-secondary)',
    padding: '5px 14px',
    cursor: 'pointer',
    fontSize: '0.82rem',
    fontWeight: 600,
    transition: 'all .2s',
};

const viewBtnActiveStyle = {
    background: 'rgba(0,255,135,0.12)',
    color: '#00FF87',
};

const modalOverlayStyle = {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.8)',
    zIndex: 1000,
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    backdropFilter: 'blur(5px)',
};

const modalContentStyle = {
    background: 'var(--bg-card)',
    border: '1px solid var(--border-color)',
    borderRadius: '12px',
    width: '90%',
    maxWidth: '1000px',
    padding: '20px',
    boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
};

const bannerStyle = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    background: 'rgba(0,255,135,0.06)',
    border: '1px solid rgba(0,255,135,0.2)',
    borderRadius: 12,
    padding: '14px 20px',
    marginBottom: 24,
};

const badgeCountStyle = {
    background: 'rgba(0,255,135,0.15)',
    color: '#00FF87',
    border: '1px solid rgba(0,255,135,0.3)',
    borderRadius: 20,
    padding: '4px 16px',
    fontWeight: 700,
    fontSize: '0.9rem',
};

const emptyStyle = {
    textAlign: 'center',
    color: 'var(--text-secondary)',
    padding: '50px 0',
    fontSize: '1rem',
};

const tableWrapper = {
    overflowX: 'auto',
    borderRadius: 10,
    border: '1px solid var(--border-color)',
};

const tableStyle = {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.9rem',
};

const thStyle = {
    padding: '12px 16px',
    borderBottom: '1px solid var(--border-color)',
    textAlign: 'left',
    fontSize: '0.78rem',
    fontWeight: 600,
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    background: 'var(--bg-card)',
};

const tdStyle = {
    padding: '11px 16px',
    borderBottom: '1px solid rgba(255,255,255,0.04)',
};

const expandBtnStyle = {
    background: 'transparent',
    border: '1px solid var(--border-color)',
    color: 'var(--text-secondary)',
    borderRadius: 4,
    cursor: 'pointer',
    padding: '2px 8px',
    fontSize: '0.8rem',
    transition: 'all .2s',
};
