import { execFileSync } from 'node:child_process';

import { expect, test } from '@playwright/test';

const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? '';
const compose = (...args: string[]) =>
    execFileSync('docker', ['compose', '-p', process.env.E2E_PROJECT ?? 'clask-e2e', ...args], {
        encoding: 'utf8',
    });

test('admin posts in #general and an invited teammate sees it live', async ({ browser }) => {
    const link = compose('exec', '-T', 'app', '/app/clask', 'invite:create', 'teammate@example.com').trim();
    expect(link).toContain('/register?token=');

    const admin = await browser.newPage();
    await admin.goto('/login');
    await admin.getByLabel('Email').fill('admin@example.com');
    await admin.getByLabel('Password').fill(adminPassword);
    await admin.getByRole('button', { name: 'Sign in' }).click();
    await admin.getByRole('link', { name: 'general', exact: true }).click();
    await expect(admin.locator('#composer')).toBeVisible();

    const teammate = await (await browser.newContext()).newPage();
    await teammate.goto(new URL(link).pathname + new URL(link).search);
    await teammate.getByLabel('Name').fill('Teammate');
    await teammate.getByLabel('Email').fill('teammate@example.com');
    await teammate.getByLabel('Password').fill('correct-horse-battery');
    await teammate.getByRole('button', { name: 'Create account' }).click();
    await teammate.getByRole('link', { name: 'general', exact: true }).click();
    await teammate.getByRole('button', { name: 'Join #general' }).click();
    await expect(teammate.locator('#composer')).toBeVisible();

    await admin.locator('#composer').fill('hello');
    await admin.locator('#composer').press('Enter');

    await expect(admin.getByRole('list', { name: 'Messages' }).getByText('hello')).toBeVisible();
    await expect(teammate.getByRole('list', { name: 'Messages' }).getByText('hello')).toBeVisible({ timeout: 2000 });
});
