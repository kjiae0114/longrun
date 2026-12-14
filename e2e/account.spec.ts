import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { completePlay } from './helpers';

test.skip(process.env.VITE_LONGRUN_ACCOUNTS !== 'true', 'PostgreSQL 계정 기능을 켠 환경에서 실행');

const password = 'R8!abcde';
const email = () => `${randomUUID()}@example.test`;

async function signUp(page: Page, address = email()) {
  await page.goto('/account');
  await page.getByRole('button', { name: '회원가입', exact: true }).click();
  await expect(page.locator('input[name="password"]')).toHaveAttribute('minlength', '8');
  await expect(page.getByText(/8자 이상 입력해 주세요/)).toBeVisible();
  await page.getByLabel('이메일').fill(address);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '가입하고 로그인' }).click();
  await expect(page.getByRole('heading', { name: '내 정보' })).toBeVisible();
  return address;
}

async function savePlay(page: Page, situation: string) {
  await page.goto('/plays/new');
  await page.getByLabel('무슨 일이 있었는가?').fill(situation);
  await page.getByRole('button', { name: '저장하고 나가기' }).click();
  await expect(page.getByText(situation, { exact: true })).toBeVisible();
}

async function session(request: APIRequestContext) {
  const response = await request.get('/api/session');
  expect(response.ok()).toBeTruthy();
  return response.json();
}

test('회원가입, 로그인, 내 정보 변경과 다시 로그인', async ({ page }) => {
  await signUp(page);
  const changedEmail = email();
  await page.getByLabel('이메일').fill(changedEmail);
  await page.getByLabel('표시 이름').fill('Long Run 사용자');
  await page.getByLabel('현재 비밀번호').fill(password);
  await page.getByRole('button', { name: '내 정보 저장' }).click();
  await expect(page.getByRole('status')).toHaveText('내 정보를 수정했습니다.');
  await page.getByRole('button', { name: '로그아웃' }).click();
  await page.getByRole('link', { name: '로그인' }).click();
  await page.getByLabel('이메일').fill(changedEmail);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await expect(page.getByLabel('표시 이름')).toHaveValue('Long Run 사용자');
});

test('브라우저 기록 중복 없는 가져오기와 계정 PLAY 재접속', async ({ page, browser }) => {
  await savePlay(page, '가져올 브라우저 PLAY');
  const address = await signUp(page);
  await page.getByRole('button', { name: '기록 가져오기' }).click();
  await expect(page.getByRole('status')).toHaveText('1개의 PLAY를 계정에 가져왔습니다.');
  await page.getByRole('button', { name: '기록 가져오기' }).click();
  await expect(page.getByRole('status')).toHaveText('0개의 PLAY를 계정에 가져왔습니다.');
  await savePlay(page, 'PostgreSQL PLAY');

  const anotherBrowser = await browser.newContext();
  try {
    const remote = await anotherBrowser.newPage();
    await remote.goto('/account');
    await remote.getByLabel('이메일').fill(address);
    await remote.getByLabel('비밀번호').fill(password);
    await remote.getByRole('button', { name: '로그인', exact: true }).click();
    await expect(remote.getByRole('heading', { name: '내 정보' })).toBeVisible();
    await remote.goto('/');
    await expect(remote.getByText('가져올 브라우저 PLAY', { exact: true })).toBeVisible();
    await expect(remote.getByText('PostgreSQL PLAY', { exact: true })).toBeVisible();
    await remote.reload();
    await expect(remote.getByText('PostgreSQL PLAY', { exact: true })).toBeVisible();
  } finally {
    await anotherBrowser.close();
  }
});

test('다른 계정의 PLAY 조회와 저장 거부, 동일 리비전 재저장 거부', async ({ page, browser }) => {
  await signUp(page);
  await savePlay(page, '다른 계정에 숨길 PLAY');
  const owner = await session(page.request);
  const ownPath = `/api/plays/${owner.user.id}`;
  const snapshot = await (await page.request.get(ownPath)).json();

  const anotherBrowser = await browser.newContext();
  try {
    const other = await anotherBrowser.newPage();
    await signUp(other);
    const otherSession = await session(other.request);
    expect((await other.request.get(ownPath)).status()).toBe(403);
    expect((await other.request.put('/api/plays', {
      headers: { 'X-CSRF-TOKEN': otherSession.csrfToken },
      data: { accountId: owner.user.id, revision: snapshot.revision, plays: [] },
    })).status()).toBe(403);
  } finally {
    await anotherBrowser.close();
  }

  const change = { accountId: owner.user.id, revision: snapshot.revision, plays: snapshot.plays };
  const options = { headers: { 'X-CSRF-TOKEN': owner.csrfToken }, data: change };
  expect((await page.request.put('/api/plays', { data: change })).status()).toBe(403);
  expect((await page.request.put('/api/plays', options)).status()).toBe(204);
  expect((await page.request.put('/api/plays', options)).status()).toBe(409);

  const after = await (await page.request.get(ownPath)).json();
  const invalid = { ...after.plays[0], stressChange: 'INVALID' };
  expect((await page.request.put('/api/plays', {
    ...options,
    data: { accountId: owner.user.id, revision: after.revision, plays: [invalid] },
  })).status()).toBe(400);
  expect(await (await page.request.get(ownPath)).json()).toEqual(after);
});

test('두 탭에서 저장이 충돌해도 현재 초안을 화면에 유지', async ({ page }) => {
  await signUp(page);
  const secondTab = await page.context().newPage();
  try {
    await page.goto('/plays/new');
    await page.getByLabel('무슨 일이 있었는가?').fill('첫 번째 탭 저장');
    await secondTab.goto('/plays/new');
    await secondTab.getByLabel('무슨 일이 있었는가?').fill('두 번째 탭에서 유지할 초안');

    await page.getByRole('button', { name: '저장하고 나가기' }).click();
    await expect(page.getByText('첫 번째 탭 저장', { exact: true })).toBeVisible();
    await secondTab.getByRole('button', { name: '저장하고 나가기' }).click();
    await expect(secondTab.getByRole('alert')).toContainText('다른 화면에서 기록이 변경되었습니다');
    await expect(secondTab.getByLabel('무슨 일이 있었는가?')).toHaveValue('두 번째 탭에서 유지할 초안');
  } finally {
    await secondTab.close();
  }
});

test('세션 만료와 네트워크 실패에서 저장하지 못한 초안을 화면에 유지', async ({ page }) => {
  await signUp(page);
  await page.goto('/plays/new');
  const draft = '저장 실패 뒤에도 남아야 할 초안';
  await page.getByLabel('무슨 일이 있었는가?').fill(draft);
  let failure: 'session' | 'network' = 'session';
  await page.route('**/api/plays', (route) => failure === 'session'
    ? route.fulfill({ status: 401, body: '{}' })
    : route.abort());

  await page.getByRole('button', { name: '저장하고 나가기' }).click();
  await expect(page.getByRole('alert')).toContainText('작성한 내용은 화면에 그대로 남아 있습니다');
  await expect(page.getByLabel('무슨 일이 있었는가?')).toHaveValue(draft);

  failure = 'network';
  await page.getByLabel('무슨 일이 있었는가?').fill(draft);
  await page.getByRole('button', { name: '저장하고 나가기' }).click();
  await expect(page.getByRole('alert')).toContainText('작성한 내용은 화면에 그대로 남아 있습니다');
  await expect(page.getByLabel('무슨 일이 있었는가?')).toHaveValue(draft);
});

test('탈퇴 시 비밀번호 재확인과 계정·PLAY 삭제', async ({ page }) => {
  const address = await signUp(page);
  await savePlay(page, '탈퇴 전에 삭제할 PLAY');
  await page.goto('/account');
  await page.getByLabel('탈퇴 확인 비밀번호').fill('incorrect-password');
  await page.getByRole('button', { name: '회원 탈퇴' }).click();
  await page.getByRole('button', { name: '계정 삭제' }).click();
  await expect(page.getByRole('alert')).toContainText('비밀번호');
  await page.getByLabel('탈퇴 확인 비밀번호').fill(password);
  await page.getByRole('button', { name: '회원 탈퇴' }).click();
  await page.getByRole('button', { name: '계정 삭제' }).click();
  await expect(page.getByRole('link', { name: '로그인' })).toBeVisible();
  await signUp(page, address);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'HOME' })).toBeVisible();
  await expect(page.getByText('탈퇴 전에 삭제할 PLAY', { exact: true })).toHaveCount(0);
});

test('회원 PLAY 완료와 휴지통 이동·복구가 PostgreSQL에 반영됨', async ({ page }) => {
  await signUp(page);
  await completePlay(page, '회원 PLAY 완료 테스트');
  await page.reload();
  await expect(page.getByText('회원 PLAY 완료 테스트', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '삭제', exact: true }).click();
  await page.getByRole('button', { name: '휴지통으로 이동' }).click();
  await page.goto('/trash');
  await expect(page.getByText('회원 PLAY 완료 테스트', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '복구', exact: true }).click();
  await expect(page.getByText('휴지통이 비어 있습니다.')).toBeVisible();
  await page.goto('/history');
  await expect(page.getByText('회원 PLAY 완료 테스트', { exact: true })).toBeVisible();
});
