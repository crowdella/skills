# Registrations by email (no Google setup)

Your site's form sends each registration straight to your inbox through **Web3Forms**, a free form-to-email service. No account, no code, about a minute.

## 1. Get your free access key
1. Go to **web3forms.com** and enter the email address that should receive registrations.
2. Open the email from Web3Forms and copy the **access key** (it looks like `1a2b3c4d-5e6f-…`).

## 2. Give the key to your assistant
Say: "Use email registration with this key: …". Your assistant sets in `event.json`:

```json
"registration": { "mode": "email", "accessKey": "your-key", "privacyUrl": "https://yourcompany.com/privacy" }
```

…and rebuilds the site. Until the key is added, the preview shows registration as inactive.

## 3. Test it
Publish or preview the site, fill in the form with your own details and check your inbox (and spam folder). Each email has the subject "New registration: <event name>", every form field, the consent wording the attendee agreed to, and the page and campaign (UTM) it came from. Reply goes straight to the attendee.

## Good to know
- **Limits:** the free plan covers 250 registrations a month. Web3Forms keeps submissions for 30 days, so **your inbox is the record**: keep the emails, or forward them to a spreadsheet.
- **Duplicates:** email mode can't spot someone registering twice (Google Sheets mode can).
- **Privacy:** attendee details pass through Web3Forms on the way to you. Mention Web3Forms as a service provider in your privacy policy.
- **Spam:** the form has a hidden trap field and ignores submissions sent faster than a person could type.
- **The key is in your page's code:** that's how Web3Forms works. It can only send email to your own address, nowhere else.
- **More than 250 a month, duplicate checks or a CRM?** Use Google Sheets mode (SETUP.md), or Crowdella.
