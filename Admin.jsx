import { useEffect, useState } from 'react'
import { api } from './api.js'
import { loungeById, spaceById } from './data.js'

export default function Admin({ onExit }) {
  const [reports, setReports] = useState(null)
  const [open, setOpen] = useState(null)
  const [log, setLog] = useState([])
  const [filter, setFilter] = useState('open')
  const [toast, setToast] = useState('')

  const load = () => api.adminReports().then(setReports).catch((e) => setToast(e.message))
  useEffect(() => { load() }, [])

  async function view(r) {
    setOpen(r)
    setLog(await api.adminRoomMessages(r))
  }
  async function act(fn, msg) {
    await fn()
    setToast(msg)
    setOpen(null)
    load()
  }

  const list = (reports ?? []).filter((r) => filter === 'all' || r.status === filter)

  return (
    <section className="admin">
      <header className="admin-head">
        <button className="icon-btn" onClick={onExit} aria-label="나가기">←</button>
        <h1>신고 관리</h1>
      </header>

      <div className="tabs">
        {[['open', '미처리'], ['resolved', '처리됨'], ['all', '전체']].map(([k, l]) => (
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>

      {toast && <p className="hint">{toast}</p>}
      {!reports && <p className="muted">불러오는 중…</p>}
      {reports && list.length === 0 && <p className="muted">신고가 없어요.</p>}

      <ul className="report-list">
        {list.map((r) => (
          <li key={r.id}>
            <button onClick={() => view(r)}>
              <span className={'pill ' + r.status}>{r.status === 'open' ? '미처리' : '처리됨'}</span>
              <b>[{spaceById(r.space)?.name ?? '전체 공간'} · {loungeById(r.lounge)?.name ?? r.lounge}] {r.reason}</b>
              <span className="tiny">#{r.id} · {new Date(r.created_at).toLocaleString('ko-KR')}</span>
            </button>
          </li>
        ))}
      </ul>

      {open && (
        <div className="sheet-bg" onClick={() => setOpen(null)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <h3>신고 #{open.id}</h3>
            <p className="muted small">{open.reason}</p>
            <div className="admin-log">
              {log.map((m) => (
                <p key={m.id} className={m.sender === open.reported ? 'reported' : ''}>
                  <span className="tiny">
                    {m.sender_nick ?? '아미'}#{m.sender_tag}
                    {m.sender === open.reported ? ' · 피신고자' : m.sender === open.reporter ? ' · 신고자' : ''}
                    {m.id === open.message_id ? ' · 신고된 글' : ''}
                  </span>
                  {m.body}
                </p>
              ))}
              {log.length === 0 && <p className="muted small">메시지 없음</p>}
            </div>
            <div className="sheet-actions wrap">
              <button className="sub-btn" onClick={() => act(() => api.adminResolve(open, false), '문제 없음으로 처리했어요')}>문제 없음</button>
              <button className="sub-btn" onClick={() => act(() => api.adminResolve(open, true), '글을 숨겼어요')}>글 숨기기</button>
              <button className="sub-btn" onClick={() => act(async () => { await api.adminBan(open.reported, 7); await api.adminResolve(open, true) }, '7일 정지했어요')}>7일 정지</button>
              <button className="cta danger" onClick={() => act(async () => { await api.adminBan(open.reported, 3650); await api.adminResolve(open, true) }, '영구 정지했어요')}>영구 정지</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
