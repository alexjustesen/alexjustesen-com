import type { FundingCampaign } from '../lib/funding';

export const laracon = {
  event: {
    name: 'Laracon US 2027',
    dates: 'Sep 20–22, 2027',
    location: 'Nashville, TN',
    url: 'https://laravel.com/laracon',
  },
  // Update the running total and date manually; goals fill in order below.
  raised: 380,
  updated: '2026-12-01',
  sponsorUrl: 'https://github.com/sponsors/alexjustesen',
  // Expected funding grows linearly from $0 on `start` to the full total on `deadline`.
  pace: {
    start: '2026-11-01',
    deadline: '2027-09-01',
  },
  goals: [
    { id: 'ticket', label: 'Ticket', target: 600 },
    { id: 'hotel', label: 'Hotel', target: 1200 },
    { id: 'flight', label: 'Flight', target: 500 },
  ],
} satisfies FundingCampaign;
