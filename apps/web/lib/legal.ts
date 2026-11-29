/**
 * Legal copy for Kivana Care, written for a Kenyan retailer. It is structured data so the layout can
 * build the contents list, anchors and summary cards from it.
 * IMPORTANT: this is a well-drafted starting point, not legal advice. Have a Kenyan advocate review it
 * (and confirm the retention periods, return window and any registrations) before relying on it.
 */
export const LEGAL_UPDATED = "19 November 2026";

export interface LegalSection { id: string; title: string; paragraphs?: string[]; bullets?: string[]; after?: string[] }
export interface LegalDoc { slug: "privacy-policy" | "terms"; eyebrow: string; title: [string, string, string]; intro: string; short: { title: string; body: string }[]; sections: LegalSection[] }

export const PRIVACY: LegalDoc = {
  slug: "privacy-policy",
  eyebrow: "Privacy",
  title: ["Our", "privacy", "policy"],
  intro: "Kivana Care is a Kenyan skincare and body-care brand. This policy explains, in plain language, what personal information we collect when you shop with us online or at our store in Nairobi, why we collect it, and the rights you have under the Data Protection Act, 2019.",
  short: [
    { title: "We collect what we need", body: "Your name, contact details and delivery address, so we can get your order to you." },
    { title: "We never see your PIN or card", body: "M-PESA PINs stay on your phone. Cards are entered on our payment partner's secure page, not ours." },
    { title: "We don't sell your data", body: "No advertising brokers, no data sales. Ever." },
    { title: "You are in control", body: "Ask us to show, correct or delete your information, and unsubscribe from emails in one click." },
  ],
  sections: [
    { id: "who-we-are", title: "Who we are", paragraphs: [
      "In this policy, “Kivana Care”, “Kivana”, “we”, “us” and “our” mean the Kivana Care skincare business, founded by Chebet Ronoh, with its store at Superior Centre, GM4, Nairobi, Kenya, and the website you are visiting.",
      "For the purposes of the Data Protection Act, 2019 (the “DPA”) and the Data Protection (General) Regulations, 2021, we are the data controller of the personal information described below. You can reach us about privacy at any time using the details in the “Contact us” section.",
    ] },
    { id: "what-we-collect", title: "Information we collect", paragraphs: ["We collect information in three ways: what you give us, what we create when you use our services, and what our payment partners confirm to us."],
      bullets: [
        "Account details: your name, email address, phone number and password (stored only as a secure hash by our authentication provider).",
        "Order details: items bought, delivery or pickup choice, delivery address (including county and town), delivery notes, and order history.",
        "Payment confirmations: for M-PESA, your Safaricom number and the M-PESA receipt number; for cards, a transaction reference and status. For in-store card payments, the approval reference from the card terminal. We do not receive or store your full card number, CVV or M-PESA PIN.",
        "In-store sales: if you buy at our shop we record what you bought, how you paid and, only if you choose to give them, your name and phone number.",
        "Messages: what you send us through the contact form, email, WhatsApp or Instagram, and your reviews and wishlist.",
        "Technical information: the device and browser type, IP address and basic security logs, used to keep the site safe and working.",
        "Marketing choices: whether you subscribed to our newsletter, and when.",
      ] },
    { id: "how-we-use", title: "How and why we use it", paragraphs: ["The DPA requires us to have a lawful reason for every use of your information. These are ours:"],
      bullets: [
        "To fulfil your order and keep you updated: this is necessary to perform our contract with you (processing payment, packing, delivery, pickup and receipts).",
        "To run your account and give you support: contract, and our legitimate interest in helping our customers.",
        "To keep Kivana secure and prevent fraud, for example verifying that an M-PESA payment is genuine before we release goods: legitimate interest and legal obligation.",
        "To keep financial and tax records as Kenyan law requires: legal obligation.",
        "To send you news, offers and new launches: only with your consent, which you can withdraw at any time.",
        "To improve our products and website using aggregated, non-identifying statistics: legitimate interest.",
      ] },
    { id: "payments", title: "Payments", paragraphs: [
      "M-PESA payments are made through Safaricom's Lipa na M-PESA (Daraja) service. When you pay, Safaricom sends you a prompt on your phone; you enter your PIN there. We only receive confirmation that the payment succeeded, the amount and the receipt number.",
      "Card payments are completed on a hosted payment page run by our payment provider. Your card details go directly to that provider and are never stored on our systems.",
      "Cash on delivery and in-store cash payments are recorded as an amount only.",
    ] },
    { id: "sharing", title: "Who we share it with", paragraphs: ["We share personal information only with people who need it to serve you, and only as much as they need:"],
      bullets: [
        "Payment partners: Safaricom (M-PESA) and our card payment provider.",
        "Delivery partners: couriers or riders who need your name, phone number and address to deliver your parcel.",
        "Technology providers: our database, authentication, file storage and hosting providers, who process data on our behalf under contract.",
        "Email and messaging providers: to send order updates and, if you opted in, newsletters.",
        "Authorities: where required by Kenyan law, a court order, or to protect our rights and the safety of others.",
      ],
      after: ["We do not sell your personal information, and we do not share it with advertisers."] },
    { id: "transfers", title: "Storing and transferring data outside Kenya", paragraphs: [
      "Some of our technology providers store data on servers outside Kenya. Where that happens we only use providers that give appropriate safeguards for your information, and we transfer only what is necessary, as the DPA requires for cross-border transfers.",
    ] },
    { id: "cookies", title: "Cookies and similar technologies", paragraphs: [
      "We use a small number of essential cookies and browser storage: a secure sign-in session (so you stay logged in) and your shopping bag (so it survives a page refresh). These are needed for the site to work and cannot be switched off in our settings.",
      "We do not currently use advertising or cross-site tracking cookies. If that changes, we will update this policy and ask for your consent first. Our pages may embed content from other services such as Instagram; those services may set their own cookies under their own policies.",
    ] },
    { id: "retention", title: "How long we keep it", bullets: [
      "Order and payment records: kept for at least five years, because Kenyan tax law requires businesses to keep records.",
      "Account details: until you ask us to delete your account, or after a long period of inactivity.",
      "Newsletter details: until you unsubscribe.",
      "Messages and support requests: kept for as long as needed to resolve your query and to handle any follow-up.",
    ], after: ["When we no longer need information, we delete it or anonymise it so it can no longer identify you."] },
    { id: "security", title: "How we protect it", paragraphs: [
      "We use encryption in transit (HTTPS), access controls so staff only see what their role needs (cashiers, for example, cannot open the admin area), secure password hashing, audit logs of sensitive actions, and verified payment confirmations. No system is perfectly secure. If a breach affects your personal information we will act quickly, and we will notify you and the Office of the Data Protection Commissioner where the DPA requires it.",
    ] },
    { id: "your-rights", title: "Your rights", paragraphs: ["Under the Data Protection Act, 2019, you have the right to:"],
      bullets: [
        "Be informed about how your data is used (this policy).",
        "Access the personal information we hold about you.",
        "Object to, or ask us to stop, certain uses, including direct marketing.",
        "Correct information that is wrong or out of date.",
        "Ask us to delete information we no longer have a good reason to keep.",
        "Receive your data in a commonly used format, where that applies.",
        "Withdraw consent at any time. This does not affect the lawfulness of what we did before.",
      ],
      after: ["To use any of these rights, write to us using the details below. We may need to confirm your identity first, and we will respond promptly and within the time the law allows. Using your rights is free."] },
    { id: "children", title: "Children", paragraphs: [
      "Our website and shop are intended for adults. We do not knowingly collect personal information from anyone under 18 without the consent of a parent or guardian. If you believe a child has given us information, please tell us and we will delete it.",
    ] },
    { id: "complaints", title: "Complaints", paragraphs: [
      "We would like the chance to put things right, so please contact us first. You also have the right to complain to the Office of the Data Protection Commissioner (ODPC) of Kenya, at odpc.go.ke, if you believe your data has been mishandled.",
    ] },
    { id: "changes", title: "Changes to this policy", paragraphs: [
      "We may update this policy as our business or the law changes. We will change the “Last updated” date at the top and, for significant changes, tell you by email or a notice on the site.",
    ] },
  ],
};

export const TERMS: LegalDoc = {
  slug: "terms",
  eyebrow: "Terms",
  title: ["Our terms", "of", "service"],
  intro: "These terms apply when you browse our website, create an account or buy from Kivana Care, whether online or in our store at Superior Centre, GM4, Nairobi. They are written to be read. Where Kenyan consumer law gives you rights, nothing here takes them away.",
  short: [
    { title: "Fair prices in Kenya shillings", body: "Prices are shown in KES. The total you see at checkout is what you pay." },
    { title: "Paid first, shipped next", body: "We prepare your order once your M-PESA or card payment is confirmed." },
    { title: "Skin is personal", body: "Patch test new products. Return rules are shaped by hygiene and safety." },
    { title: "Kenyan law applies", body: "These terms are governed by the laws of Kenya, and we try to settle problems talking first." },
  ],
  sections: [
    { id: "agreement", title: "Agreeing to these terms", paragraphs: [
      "By using our website, creating an account, or placing an order online or in store, you agree to these Terms of Service and to our Privacy Policy. If you do not agree, please do not use our services.",
      "You must be at least 18 years old, or have the permission of a parent or guardian, to buy from us.",
    ] },
    { id: "who-we-are", title: "Who we are", paragraphs: [
      "“Kivana Care”, “Kivana”, “we”, “us” and “our” means the Kivana Care skincare and body-care business, founded by Chebet Ronoh, trading from Superior Centre, GM4, Nairobi, Kenya and through this website.",
    ] },
    { id: "your-account", title: "Your account", bullets: [
      "Give us accurate information and keep it up to date, especially your phone number and delivery address.",
      "Keep your password private. You are responsible for activity on your account, so tell us straight away if you think someone else has used it.",
      "We may suspend or close an account that is used for fraud, abuse, or in breach of these terms.",
    ] },
    { id: "products", title: "Our products and skin safety", paragraphs: [
      "Kivana Care makes body-care and skincare products. Photos and descriptions are as accurate as we can make them, but colours can look slightly different on different screens, and handmade or small-batch products may vary a little between batches.",
      "Skin reacts differently from person to person. Read the ingredients list on the product page before you buy, and do a small patch test before first use, especially if you have allergies or sensitive skin. Stop using a product and see a doctor if it causes irritation.",
      "Our products are cosmetics. Nothing on this site is medical advice, and results vary.",
    ] },
    { id: "prices", title: "Prices and availability", bullets: [
      "All prices are in Kenya shillings (KES). Where tax applies it is shown at checkout.",
      "Prices and stock can change. The price you pay is the price shown when you place your order.",
      "If we make an obvious pricing error we will tell you before shipping and you can choose to proceed at the correct price or cancel for a full refund.",
      "We hold stock for paid orders only. If an item sells out while you are checking out, we will let you know and refund you promptly where you have already paid.",
    ] },
    { id: "ordering", title: "Placing an order and paying", paragraphs: [
      "Your order is a request to buy. It becomes a contract when we confirm that your payment has been received and we accept the order. We may decline an order, for example if a product is unavailable or we suspect fraud.",
    ], bullets: [
      "M-PESA: you will receive an STK prompt on your Safaricom phone. Enter your PIN only on that prompt. We process your order after Safaricom confirms the payment, and the amount must match your order total.",
      "Cards: payment is completed on our payment provider's secure page.",
      "Cash on delivery: where offered for your delivery area, you pay the rider on delivery. Please have the exact amount ready.",
      "In store: we accept cash, M-PESA and card. You will receive a receipt.",
      "Discount codes: each code has its own conditions (such as a minimum order, expiry date or usage limit) and cannot be exchanged for cash.",
    ] },
    { id: "delivery", title: "Delivery and pickup", paragraphs: [
      "Delivery options, fees and estimated times for your area are shown at checkout before you pay. Estimates are not guarantees; delays can occur because of traffic, weather or the courier. Please make sure someone is available to receive your parcel and that your phone number is correct, because riders will call you.",
      "You can choose to pick up your order from our store at Superior Centre, GM4, Nairobi during opening hours, which are shown on our Contact page and in the website footer. Please bring your order number.",
      "Risk in the goods passes to you when they are delivered to you or handed over at pickup.",
    ] },
    { id: "returns", title: "Returns, exchanges and refunds", paragraphs: [
      "Because skin-care products touch your body, we are careful about hygiene. Our approach is:",
    ], bullets: [
      "Wrong, damaged or defective items: contact us within 3 days of receiving your order with your order number and a photo. We will replace the item or refund you.",
      "Unopened, unused items in their original sealed packaging may be returned within 7 days of receipt for a refund or exchange.",
      "Opened or used products cannot be returned for hygiene reasons, unless they are faulty.",
      "Refunds go back to the payment method you used. M-PESA refunds are sent to the Safaricom number used for the payment. We aim to process approved refunds promptly.",
      "Your rights under the Consumer Protection Act, 2012 and other Kenyan law are not affected.",
    ], after: ["Please confirm your return window with us when you contact us; any change to these periods will be shown on this page."] },
    { id: "your-content", title: "Reviews and your content", paragraphs: [
      "If you post a review, photo or message to us, you confirm it is honest and yours to share, and you give us permission to display it on our website and social channels. We may remove content that is abusive, unlawful or misleading. We never invent customer reviews.",
    ] },
    { id: "acceptable-use", title: "Using the website properly", bullets: [
      "Do not attempt to break, scrape, overload or gain unauthorised access to the website, admin area or point-of-sale system.",
      "Do not use the site for anything unlawful or to harm others.",
      "Do not use automated tools to place orders or to abuse discount codes.",
    ] },
    { id: "intellectual-property", title: "Our brand and content", paragraphs: [
      "The Kivana Care name, logo, butterfly mark, product names, photographs, text and design belong to Kivana Care or its licensors and are protected by Kenyan and international intellectual-property laws. You may view and share our pages for personal use, but you may not copy, sell or reuse our content commercially without our written permission.",
    ] },
    { id: "liability", title: "Our responsibility", paragraphs: [
      "We will provide our products and services with reasonable care and skill. Nothing in these terms excludes or limits liability that cannot lawfully be excluded, including for death or personal injury caused by negligence, fraud, or your rights under the Consumer Protection Act, 2012.",
      "Subject to that, we are not liable for indirect or consequential losses, or for delays or failures caused by events outside our reasonable control (such as network or M-PESA outages, strikes or severe weather). Our total liability for any order is limited to the amount you paid for it.",
    ] },
    { id: "third-parties", title: "Third-party services", paragraphs: [
      "Payments and deliveries involve third parties such as Safaricom (M-PESA), our card payment provider and couriers. Their own terms apply to their services. Links to other websites, such as Instagram, are for your convenience, and we are not responsible for their content.",
    ] },
    { id: "privacy", title: "Your personal information", paragraphs: [
      "How we handle personal information is explained in our Privacy Policy, which forms part of these terms.",
    ] },
    { id: "governing-law", title: "Governing law and disputes", paragraphs: [
      "These terms are governed by the laws of Kenya. If something goes wrong, please contact us first. We would much rather fix it with you directly, and most problems are settled that way. If we cannot agree, either of us may refer the matter to mediation, and, failing that, to the courts of Kenya, which will have jurisdiction.",
      "You also keep any right you have to complain to a Kenyan regulator or consumer-protection body.",
    ] },
    { id: "changes", title: "Changes to these terms", paragraphs: [
      "We may update these terms from time to time. The version in force when you place an order is the one that applies to that order. The “Last updated” date above shows when they last changed.",
    ] },
  ],
};
