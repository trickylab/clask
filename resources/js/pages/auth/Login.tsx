import { Form, Head } from '@inertiajs/react';

import Field from '../../components/Field';
import AuthCard from '../../layouts/AuthCard';

export default function Login() {
    return (
        <AuthCard title="Sign in to Clask">
            <Head title="Sign in" />
            <Form action="/login" method="post">
                {({ errors, processing }) => (
                    <>
                        <Field
                            label="Email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            error={errors.email}
                        />
                        <Field
                            label="Password"
                            name="password"
                            type="password"
                            autoComplete="current-password"
                            required
                            error={errors.password}
                        />
                        <label className="mb-4 flex items-center gap-2 text-sm text-neutral-300">
                            <input type="checkbox" name="remember" value="true" /> Remember me
                        </label>
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-md bg-violet-600 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-60"
                        >
                            {processing ? 'Signing in…' : 'Sign in'}
                        </button>
                    </>
                )}
            </Form>
        </AuthCard>
    );
}
