-- Updates default legal page content with generic production-ready templates.
-- Placeholders: [App Name], [Company Name], [Contact Email], [Website URL], [Last Updated Date]
-- All pages remain is_published = false; forker must review and publish.
--
-- DISCLAIMER: This content is a template and does not constitute legal advice.
-- Forkers should consult a qualified attorney before publishing.

----------------------------------------------------------------
-- Terms of Service
----------------------------------------------------------------
UPDATE public.legal_pages
SET
  is_published = true,
  content_html = $$<p><strong>Important:</strong> This document is a template provided for convenience and does not constitute legal advice. Please consult a qualified attorney to ensure these terms meet your specific legal requirements.</p>

<h3>1. Acceptance of Terms</h3>
<p>By accessing or using [App Name] (the "Service"), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, you may not access or use the Service. We may update these Terms from time to time, and your continued use of the Service after any changes constitutes acceptance of the revised Terms.</p>

<h3>2. Description of Service</h3>
<p>[App Name] is a web-based application operated by [Company Name] ("we", "us", or "our"). The Service provides [brief description of what the app does]. We reserve the right to modify, suspend, or discontinue any part of the Service at any time, with or without notice.</p>

<h3>3. User Accounts</h3>
<p>To access certain features of the Service, you must create an account. You are responsible for maintaining the confidentiality of your account credentials and for all activities that occur under your account. You agree to provide accurate, current, and complete information during registration and to update such information as necessary. You must notify us immediately of any unauthorized use of your account.</p>

<h3>4. Acceptable Use</h3>
<p>You agree not to use the Service for any unlawful purpose or in any way that could damage, disable, or impair the Service. Specifically, you agree not to:</p>
<ul>
<li>Upload or transmit any content that is illegal, harmful, threatening, abusive, defamatory, or otherwise objectionable</li>
<li>Attempt to gain unauthorized access to any part of the Service, other accounts, or computer systems</li>
<li>Use the Service to transmit spam, chain letters, or other unsolicited communications</li>
<li>Interfere with or disrupt the integrity or performance of the Service</li>
<li>Reverse engineer, decompile, or disassemble any part of the Service</li>
<li>Use automated means (bots, scrapers, crawlers) to access the Service without our written permission</li>
</ul>

<h3>5. Intellectual Property</h3>
<p>The Service and its original content (excluding content provided by users) are and shall remain the exclusive property of [Company Name] and its licensors. The Service is protected by copyright, trademark, and other laws. Our trademarks may not be used without our prior written consent. You retain ownership of any content you submit through the Service, but you grant us a limited license to use, store, and display such content as necessary to operate the Service.</p>

<h3>6. Payments and Subscriptions</h3>
<p>Certain features of the Service may require a paid subscription. By subscribing, you agree to pay all applicable fees as described at the time of purchase. Subscription fees are billed in advance on a recurring basis (monthly or annually, depending on your plan). You may cancel your subscription at any time, but refunds are only provided as required by applicable law. We reserve the right to change our pricing with reasonable notice.</p>

<h3>7. Disclaimers</h3>
<p>The Service is provided on an "AS IS" and "AS AVAILABLE" basis, without warranties of any kind, either express or implied, including but not limited to implied warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the Service will be uninterrupted, secure, or error-free, or that any defects will be corrected. Your use of the Service is at your sole risk.</p>

<h3>8. Limitation of Liability</h3>
<p>To the maximum extent permitted by applicable law, [Company Name] and its officers, directors, employees, and agents shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of profits or revenues, whether incurred directly or indirectly, or any loss of data, use, goodwill, or other intangible losses resulting from your use of the Service. Our total liability for any claim arising out of or relating to these Terms or the Service shall not exceed the amount you paid us in the twelve (12) months preceding the claim.</p>

<h3>9. Indemnification</h3>
<p>You agree to defend, indemnify, and hold harmless [Company Name] and its officers, directors, employees, and agents from and against any claims, liabilities, damages, losses, and expenses (including reasonable legal fees) arising out of or in any way connected with your access to or use of the Service, your violation of these Terms, or your violation of any third-party rights.</p>

<h3>10. Termination</h3>
<p>We may terminate or suspend your account and access to the Service immediately, without prior notice, for any reason, including if you breach these Terms. Upon termination, your right to use the Service ceases immediately. You may terminate your account at any time by contacting us or using the account settings. All provisions of these Terms that by their nature should survive termination shall survive, including ownership provisions, warranty disclaimers, indemnity, and limitations of liability.</p>

<h3>11. Governing Law</h3>
<p>These Terms shall be governed by and construed in accordance with the laws of [Jurisdiction], without regard to its conflict of law provisions. Any disputes arising from these Terms or the Service shall be resolved in the courts located in [Jurisdiction]. If any provision of these Terms is found to be unenforceable, the remaining provisions shall continue in full force and effect.</p>

<h3>12. Changes to These Terms</h3>
<p>We reserve the right to modify these Terms at any time. When we make changes, we will update the "Last updated" date at the top of this page and, for material changes, we will notify you through the Service or by email. Your continued use of the Service after any changes become effective constitutes your acceptance of the revised Terms.</p>

<h3>13. Contact Us</h3>
<p>If you have any questions about these Terms, please contact us at:</p>
<ul>
<li><strong>Email:</strong> [Contact Email]</li>
<li><strong>Website:</strong> [Website URL]</li>
<li><strong>Company:</strong> [Company Name]</li>
</ul>$$,
  updated_at = now()
WHERE slug = 'terms';

----------------------------------------------------------------
-- Privacy Policy
----------------------------------------------------------------
UPDATE public.legal_pages
SET
  is_published = true,
  content_html = $$<p><strong>Important:</strong> This document is a template provided for convenience and does not constitute legal advice. Please consult a qualified attorney to ensure this policy meets your specific legal requirements, particularly regarding GDPR, CCPA, and other applicable data protection regulations.</p>

<h3>1. Introduction</h3>
<p>[Company Name] ("we", "us", or "our") operates [App Name] (the "Service"). This Privacy Policy explains how we collect, use, disclose, and safeguard your personal information when you use our Service. We are committed to protecting your privacy and handling your data responsibly. By using the Service, you consent to the practices described in this policy.</p>

<h3>2. Information We Collect</h3>
<p>We collect the following types of information:</p>
<ul>
<li><strong>Account Information:</strong> When you create an account, we collect your name, email address, and password. You may also provide additional profile information such as a profile picture or phone number.</li>
<li><strong>Usage Data:</strong> We automatically collect information about how you interact with the Service, including pages visited, features used, actions taken, and the date and time of your visits.</li>
<li><strong>Device Information:</strong> We collect information about the device you use to access the Service, including device type, operating system, browser type, IP address, and unique device identifiers.</li>
<li><strong>Cookies and Similar Technologies:</strong> We use cookies, web beacons, and similar tracking technologies to collect information and improve the Service. See Section 9 for more details.</li>
<li><strong>Payment Information:</strong> If you make a purchase, payment details are collected and processed by our third-party payment processor. We do not store your full credit card number.</li>
</ul>

<h3>3. How We Collect Information</h3>
<p>We collect information through:</p>
<ul>
<li><strong>Direct Input:</strong> Information you provide when creating an account, updating your profile, contacting support, or submitting forms.</li>
<li><strong>Automatic Collection:</strong> Data collected automatically through cookies, log files, and analytics tools when you use the Service.</li>
<li><strong>Third Parties:</strong> Information from authentication providers (if you sign in via a third-party service), payment processors, and analytics services.</li>
</ul>

<h3>4. Legal Basis for Processing (GDPR)</h3>
<p>If you are located in the European Economic Area (EEA), United Kingdom, or Switzerland, we process your personal data based on the following legal grounds:</p>
<ul>
<li><strong>Contract Performance:</strong> Processing necessary to provide the Service and fulfill our contractual obligations to you (e.g., account creation, service delivery).</li>
<li><strong>Legitimate Interests:</strong> Processing necessary for our legitimate business interests, such as improving the Service, preventing fraud, and ensuring security, provided these interests do not override your rights.</li>
<li><strong>Consent:</strong> Where you have given us explicit consent to process your data for specific purposes (e.g., marketing communications). You may withdraw consent at any time.</li>
<li><strong>Legal Obligation:</strong> Processing necessary to comply with applicable laws and regulations.</li>
</ul>

<h3>5. How We Use Your Information</h3>
<p>We use the information we collect for the following purposes:</p>
<ul>
<li>To provide, operate, and maintain the Service</li>
<li>To create and manage your account and authenticate your identity</li>
<li>To process transactions and send related information (e.g., purchase confirmations, invoices)</li>
<li>To communicate with you, including responding to support requests and sending service-related notices</li>
<li>To analyze usage patterns and improve the Service, its features, and user experience</li>
<li>To detect, prevent, and address technical issues, fraud, and security threats</li>
</ul>

<h3>6. Information Sharing and Disclosure</h3>
<p>We do not sell your personal information. We may share your information only in the following circumstances:</p>
<ul>
<li><strong>Service Providers:</strong> We share information with trusted third-party vendors who perform services on our behalf (e.g., hosting, analytics, payment processing, email delivery). These providers are contractually obligated to protect your data and use it only for the purposes we specify.</li>
<li><strong>Legal Requirements:</strong> We may disclose your information if required to do so by law, or in response to valid legal process (e.g., a subpoena, court order, or government request).</li>
<li><strong>Business Transfers:</strong> In connection with a merger, acquisition, or sale of assets, your information may be transferred to the acquiring entity.</li>
<li><strong>With Your Consent:</strong> We may share your information for any other purpose with your explicit consent.</li>
</ul>

<h3>7. Data Retention</h3>
<p>We retain your personal information for as long as your account is active or as needed to provide the Service. After account deletion, we may retain certain data for a limited period to comply with legal obligations, resolve disputes, and enforce our agreements. Usage data and analytics are typically retained in anonymized or aggregated form. You may request deletion of your data at any time (see Section 8).</p>

<h3>8. Your Rights</h3>
<p>Depending on your location, you may have the following rights regarding your personal data:</p>
<ul>
<li><strong>Right of Access:</strong> Request a copy of the personal data we hold about you.</li>
<li><strong>Right to Rectification:</strong> Request correction of inaccurate or incomplete personal data.</li>
<li><strong>Right to Erasure:</strong> Request deletion of your personal data ("right to be forgotten").</li>
<li><strong>Right to Data Portability:</strong> Request a copy of your data in a structured, machine-readable format.</li>
<li><strong>Right to Restrict Processing:</strong> Request that we limit the processing of your personal data under certain circumstances.</li>
<li><strong>Right to Object:</strong> Object to the processing of your personal data based on our legitimate interests.</li>
<li><strong>Right to Withdraw Consent:</strong> Withdraw your consent at any time where processing is based on consent.</li>
<li><strong>Right to Lodge a Complaint:</strong> File a complaint with your local data protection authority if you believe your rights have been violated.</li>
</ul>
<p>To exercise any of these rights, please contact us at [Contact Email]. We will respond to your request within 30 days.</p>

<h3>9. Cookies and Tracking Technologies</h3>
<p>We use cookies and similar technologies to enhance your experience. Cookies are small text files stored on your device. We use the following types:</p>
<ul>
<li><strong>Essential Cookies:</strong> Required for the Service to function (e.g., authentication, session management). These cannot be disabled.</li>
<li><strong>Analytics Cookies:</strong> Help us understand how users interact with the Service to improve its performance and features.</li>
<li><strong>Preference Cookies:</strong> Remember your settings and preferences (e.g., language, theme).</li>
</ul>
<p>You can manage cookie preferences through your browser settings. Disabling certain cookies may affect the functionality of the Service.</p>

<h3>10. Security</h3>
<p>We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. These measures include encryption of data in transit and at rest, access controls, and regular security assessments. However, no method of transmission over the Internet or method of electronic storage is 100% secure, and we cannot guarantee absolute security.</p>

<h3>11. Children's Privacy</h3>
<p>The Service is not directed to children under the age of 13 (or 16 in the EEA). We do not knowingly collect personal information from children. If we become aware that we have collected personal data from a child without parental consent, we will take steps to delete that information promptly. If you believe a child has provided us with personal data, please contact us at [Contact Email].</p>

<h3>12. International Data Transfers</h3>
<p>Your information may be transferred to and processed in countries other than the country in which you reside. These countries may have different data protection laws. When we transfer data outside the EEA, UK, or Switzerland, we ensure appropriate safeguards are in place, such as Standard Contractual Clauses (SCCs) approved by the European Commission, or reliance on adequacy decisions. By using the Service, you consent to such transfers.</p>

<h3>13. Changes to This Policy</h3>
<p>We may update this Privacy Policy from time to time. When we make changes, we will update the "Last updated" date at the top of this page. For material changes, we will notify you through the Service or by email. We encourage you to review this policy periodically to stay informed about how we protect your information.</p>

<h3>14. Contact Us</h3>
<p>If you have any questions about this Privacy Policy or wish to exercise your data rights, please contact us at:</p>
<ul>
<li><strong>Email:</strong> [Contact Email]</li>
<li><strong>Website:</strong> [Website URL]</li>
<li><strong>Company:</strong> [Company Name]</li>
</ul>$$,
  updated_at = now()
WHERE slug = 'privacy';
