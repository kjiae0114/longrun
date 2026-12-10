import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, ScrollRestoration } from 'react-router-dom';
import { AccountContext } from '../account/AccountContext';
import { accountsEnabled, api } from '../account/api';
import type { Session } from '../account/api';
import { clearMemberStorage, loadMemberStorage } from '../storage/memberStorage';

let initialSession: Promise<Session> | undefined;

function initializeSession() {
  initialSession ??= (async () => {
    const next = await api<Session>('session');
    if (next.user === null) clearMemberStorage();
    else await loadMemberStorage({ ...next, user: next.user });
    return next;
  })();
  return initialSession;
}

export function Layout() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!accountsEnabled) return;
    let active = true;
    void initializeSession().then(
      (next) => { if (active) setSession(next); },
      () => { if (active) setError(true); },
    );
    return () => { active = false; };
  }, []);

  return (
    <div className="layout">
      <header className="header">
        <Link to="/" className="brand">
          LONG RUN
        </Link>
        <nav aria-label="메인">
          <NavLink to="/" end>
            HOME
          </NavLink>
          <NavLink to="/history">HISTORY</NavLink>
          {session && <NavLink to="/account">{session.user ? '내 정보' : '로그인'}</NavLink>}
        </nav>
      </header>
      <main className="main">
        {error ? (
          <p role="alert">기록 서버에 연결하지 못했습니다. <button onClick={() => window.location.reload()}>다시 시도</button></p>
        ) : !accountsEnabled || session !== null ? (
          <AccountContext.Provider value={session}><Outlet /></AccountContext.Provider>
        ) : <p role="status">기록을 불러오는 중입니다.</p>}
      </main>
      <footer className="footer">
        <span>관리</span>
        <Link to="/trash">휴지통</Link>
        <Link to="/backup">데이터 백업</Link>
      </footer>
      <ScrollRestoration />
    </div>
  );
}
