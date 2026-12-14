import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAccount } from '../account/AccountContext';
import { accountAction, accountsEnabled, ApiError } from '../account/api';
import type { User } from '../account/api';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { importGuestPlays } from '../storage/memberStorage';
import { getStoreErrorMessage } from '../storage/errorMessages';

function messageFor(error: unknown) {
  if (!(error instanceof ApiError)) return '요청을 완료하지 못했습니다. 연결을 확인해 주세요.';
  if (error.status === 429) return '로그인 시도가 많습니다. 잠시 후 다시 시도해 주세요.';
  if (error.status === 409) return '이미 사용 중인 이메일입니다.';
  if (error.status === 401 || error.status === 403) return '이메일과 비밀번호 또는 로그인 상태를 확인해 주세요.';
  if (error.status === 400) return '입력값을 확인해 주세요. 비밀번호는 8자 이상이어야 하며, 너무 길면 줄여 주세요.';
  return '요청을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.';
}

export function AccountPage() {
  const session = useAccount();
  const [user, setUser] = useState(session?.user ?? null);
  const [registering, setRegistering] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  if (!accountsEnabled || session === null) return <Navigate to="/" replace />;
  const activeSession = session;

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      await action();
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setBusy(false);
    }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      const credentials = { email: String(data.get('email')), password: String(data.get('password')) };
      if (registering) await accountAction(activeSession, 'register', 'POST', credentials);
      await accountAction(activeSession, 'login', 'POST', credentials);
      window.location.replace('/account');
    });
  }

  function updateProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void run(async () => {
      const next = await accountAction<User>(activeSession, 'account', 'PATCH', {
        email: String(data.get('email')),
        displayName: String(data.get('name')),
        password: String(data.get('password')),
      });
      setUser(next);
      setStatus('내 정보를 수정했습니다.');
    });
  }

  return (
    <>
      <h1>{user ? '내 정보' : registering ? '회원가입' : '로그인'}</h1>
      {user === null ? (
        <form className="panel" onSubmit={signIn}>
          <p className="page-intro">현재 비밀번호 재설정 기능은 제공하지 않습니다. 비밀번호를 잊으면 계정에 다시 로그인할 수 없으니, 가입 후 기록을 주기적으로 백업해 주세요.</p>
          <label className="field">이메일<input name="email" type="email" autoComplete="email" required /></label>
          <div className="field">
            <label htmlFor="account-password">비밀번호</label>
            <input id="account-password" name="password" type="password"
              autoComplete={registering ? 'new-password' : 'current-password'}
              placeholder={registering ? '8자 이상 입력' : '비밀번호 입력'}
              minLength={registering ? 8 : undefined} required />
            {registering && <small className="field-hint">
              8자 이상 입력해 주세요. 영문·숫자·기호만 쓰면 최대 72자까지예요. 한글이나 이모지를 쓰면 그보다 짧을 수 있어요. 다른 사이트에서 쓰는 비밀번호는 피해주세요.
            </small>}
          </div>
          <div className="actions">
            <button type="submit" className="primary" disabled={busy}>{registering ? '가입하고 로그인' : '로그인'}</button>
            <button type="button" disabled={busy} onClick={() => { setRegistering(!registering); setError(''); }}>
              {registering ? '로그인 화면' : '회원가입'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <form className="panel" onSubmit={updateProfile}>
            <label className="field">이메일<input name="email" type="email" autoComplete="email" defaultValue={user.email} required /></label>
            <label className="field">표시 이름<input name="name" autoComplete="nickname" defaultValue={user.displayName} maxLength={80} /></label>
            <label className="field">현재 비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
            <button type="submit" className="primary" disabled={busy}>내 정보 저장</button>
          </form>
          <section className="detail-section">
            <h2>브라우저 기록 가져오기</h2>
            <p>이 브라우저의 PLAY를 계정에 복사합니다. 동일한 ID의 기록은 건너뜁니다.</p>
            <button type="button" disabled={busy} onClick={() => run(async () => {
              try {
                const count = await importGuestPlays();
                setStatus(`${count}개의 PLAY를 계정에 가져왔습니다.`);
              } catch (caught) {
                setError(getStoreErrorMessage(caught));
              }
            })}>기록 가져오기</button>
          </section>
          <section className="detail-section">
            <h2>계정 관리</h2>
            <p>비밀번호 재설정 기능은 제공하지 않습니다. 비밀번호를 잊으면 계정에 다시 로그인할 수 없으니, <Link to="/backup">데이터 백업</Link>을 주기적으로 내려받아 보관해 주세요.</p>
            <div className="actions">
              <button disabled={busy} onClick={() => run(async () => {
                await accountAction(activeSession, 'logout', 'POST');
                window.location.replace('/');
              })}>로그아웃</button>
              <Link to="/backup">데이터 백업</Link>
            </div>
            <form className="panel" onSubmit={(event) => { event.preventDefault(); setConfirming(true); }}>
              <p>탈퇴하면 계정과 서버에 저장된 PLAY가 영구 삭제됩니다.</p>
              <label className="field">탈퇴 확인 비밀번호<input type="password" autoComplete="current-password"
                value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
              <button type="submit" className="danger" disabled={busy}>회원 탈퇴</button>
            </form>
          </section>
          {confirming && <ConfirmDialog
            message="계정과 서버 기록을 영구 삭제할까요?"
            confirmLabel="계정 삭제"
            danger
            onCancel={() => setConfirming(false)}
            onConfirm={() => {
              setConfirming(false);
              void run(async () => {
                await accountAction(activeSession, 'account', 'DELETE', { password });
                window.location.replace('/');
              });
            }}
          />}
        </>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
