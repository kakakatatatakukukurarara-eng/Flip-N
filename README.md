This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Push reminders

## Supabase migrations

Apply all SQL migrations before using account features that require database tables:

```bash
npx supabase db push
```

The quiz history migration is [`supabase/migrations/20261110000000_create_quiz_attempts.sql`](./supabase/migrations/20261110000000_create_quiz_attempts.sql).
If the migration has not been applied, quiz answers remain available locally and synchronization reports local-only storage instead of repeatedly failing.

Logged-in users can receive a push notification when review cards are due, even when FLIP-N is closed. Apply the migration in `supabase/migrations/20261126000000_create_push_subscriptions.sql` and configure these environment variables for local development and deployment:

- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`: generate a matching pair with `yarn web-push generate-vapid-keys`. The public key is exposed to the browser; keep the private key secret.
- `VAPID_SUBJECT`: a contact URI such as `mailto:admin@example.com`.
- `SUPABASE_SERVICE_ROLE_KEY`: the Supabase service-role key. Keep it server-side and secret.
- `CRON_SECRET`: a long, random secret used to authorize the scheduled sender.

Vercel runs `/api/push/send` every five minutes; use a deployment plan that supports this cron frequency. Notifications are sent within five minutes of the user's local reminder time, and only when at least one card is due. Guest reminders still require the browser tab to be open.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
