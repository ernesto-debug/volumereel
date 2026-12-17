import Link from 'next/link'
import { PrivacyChoices } from '@/components/PrivacyChoices'

export const metadata = {
  title: 'Privacy policy',
  description: 'How VolumeReel handles account data, payments, creator content and analytics, and how to change your choices.',
}

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10 sm:py-16">
      <Link href="/" className="text-sm font-medium text-brand-ink hover:underline">← VolumeReel</Link>
      <article className="mt-10 text-[16px] leading-7 text-ink-2 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_p+p]:mt-3 [&_a]:text-brand-ink [&_a]:underline [&_a]:underline-offset-4">
        <h1 className="text-4xl font-semibold tracking-tight text-ink sm:text-5xl">Privacy policy</h1>
        <p className="mt-4 text-sm">Last updated December 17, 2026</p>
        <p>VolumeReel provides a library of AI-generated reaction clips, tools for finding video ideas and an API. This page explains how we use your information and how to reach us about a post, an account or a privacy request.</p>

        <h2 id="choices">Your analytics choice</h2>
        <p>Optional analytics stay off until you allow them. You can still browse, buy and sign in if you decline. We remember this choice for 180 days in this browser. You can change it here at any time. Global Privacy Control overrides an earlier opt-in.</p>
        <PrivacyChoices inline />

        <h2>Traffic verification and analytics</h2>
        <p><strong className="text-ink">Ship or Die.</strong> With your permission, we use the <a href="https://www.ship-or-die.com/hackathon/verify.js">hackathon verification script</a> to help the organizers verify traffic sources. It sends our site identifier, page path, referring site, campaign source and medium, and whether the URL contains a supported ad click identifier. It sends a yes or no flag for that identifier. The script does not set tracking cookies or use a persistent browser ID.</p>
        <p><strong className="text-ink">Beacon.</strong> With your permission, our analytics service uses the page address without the query string or fragment, referring site, window width, visitor and session IDs, activity signals and events such as checkout and purchase. We use these to understand traffic, estimate active visitors and measure sales. We may include the visitor ID in Stripe checkout metadata to connect a purchase to a visit.</p>
        <p>Beacon stores a visitor ID in a first-party cookie for up to a year after a visit and also in local storage. Its session ID rotates after 30 minutes of inactivity. Declining removes these IDs from this browser. Withdrawing permission stops future tracking and does not erase data already sent.</p>

        <h2>Accounts, purchases and support</h2>
        <p>We use your email, sign-in requests, license and API key records to provide access and prevent abuse. We process purchase amounts, payment status, refunds, invoice details and billing information to fulfill orders and keep financial records. <a href="https://stripe.com/privacy">Stripe</a> handles payment details. Resend delivers sign-in codes, access emails and other messages.</p>
        <p>If you register for a call, contact us or flag a clip, we use the details you submit to respond. You can opt out of promotional emails using their unsubscribe link. We keep opt-out records so we can respect your choice.</p>

        <h2>Site storage and security</h2>
        <p>Cookies keep you signed in, link a checkout to your browser and remember applicable pricing. The license cookie can last up to 400 days, the checkout cookie up to two hours and a pricing cookie up to 180 days. We may use your country to show regional pricing. Browser storage can also hold your preferences, saved hooks and app details until you clear it.</p>
        <p>Our hosting, database, email and payment providers process data to operate the service. Requests can expose an IP address and browser information to the receiving service. We use access records and rate limits to protect accounts, downloads and API access. We may disclose information when required by law.</p>

        <h2>Creator posts and external links</h2>
        <p>We use public post links, creator handles, captions, engagement figures and examples of creator footage to illustrate formats and as references for reaction clips. Original post metrics belong to the linked posts. Platforms such as TikTok, Instagram and X apply their own privacy policies when you follow a link.</p>

        <h2>Retention and requests</h2>
        <p>We keep account and purchase records to provide ongoing license access, resolve disputes and meet accounting obligations. Retention depends on the record and its purpose. Clearing browser data does not delete server records.</p>
        <p>Depending on where you live, you may have rights to access, correct, delete or receive a copy of your data, object to processing or complain to a privacy authority. For a request or a creator removal inquiry, contact Ernesto, founder of VolumeReel, at <a href="https://x.com/ErnestoSOFTWARE">@ErnestoSOFTWARE</a> and ask for a private channel. Include the relevant page or post link when appropriate. Never post account details, license keys or payment information publicly. We may need to verify your identity.</p>
      </article>
    </main>
  )
}
