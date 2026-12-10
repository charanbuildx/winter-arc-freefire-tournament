-- ==============================================================================
-- WINTER ARC — LOCAL DEVELOPMENT DEMO SEED (DO NOT RUN IN PRODUCTION)
-- Clearly labeled demo/sample rules, announcements, and FAQ for local testing.
-- Note: Real user registrations require valid auth.users entries created via
-- Supabase Auth signup or the admin API.
-- ==============================================================================

UPDATE public.tournaments
SET
  start_time = '18:30 IST',
  prize_pool = '[DEMO] To Be Finalized by Organizer',
  rules = '[
    "[DEMO] All players must register with their authentic Free Fire UID and IGN.",
    "[DEMO] Emulators, hacks, third-party scripts, or teaming are strictly prohibited.",
    "[DEMO] Players must join the custom room 15 minutes before match start.",
    "[DEMO] Entry fee verification via UTR is mandatory prior to room credential release."
  ]'::jsonb,
  match_info = '{
    "mode": "[DEMO] Battle Royale — Squad & Solo Qualifier",
    "maps": "[DEMO] Bermuda / Purgatory / Alpine",
    "scoring_system": "[DEMO] Booyah: 12 pts | 2nd: 9 pts | 3rd: 8 pts | 1 pt per elimination",
    "check_in_window": "[DEMO] 18:00 IST — 18:25 IST"
  }'::jsonb
WHERE slug = 'winter-arc-2026';

UPDATE public.site_settings
SET setting_value = '[
  {
    "question": "[DEMO] How do I verify my UPI payment?",
    "answer": "After scanning the organizer UPI QR code and paying ₹25 (Individual) or ₹100 (Squad), enter your 12-digit UTR number and upload the screenshot on the Payment page."
  },
  {
    "question": "[DEMO] When will Room ID and Password be visible?",
    "answer": "Room credentials appear inside your Player Dashboard once your payment is approved and the organizer publishes the match room."
  },
  {
    "question": "[DEMO] Can I change my Free Fire UID after approval?",
    "answer": "No. Approved registrations are locked to prevent roster manipulation. Contact the organizer for authorized changes."
  }
]'::jsonb
WHERE setting_key = 'faq_items';
