'use client';

import { useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';

interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

const faqs: FAQItem[] = [
  {
    id: 'create-account',
    category: 'Getting Started',
    question: 'How do I create an account?',
    answer:
      'Visit the registration page to sign up with your email and password, or sign in directly with Google. New accounts start with the BUYER role.',
  },
  {
    id: 'free-items',
    category: 'Getting Started',
    question: 'How do free items work?',
    answer:
      'Items listed with a $0 starting price are automatically marked as FREE Buy-It-Now items. The first authenticated user to claim a free item receives it immediately.',
  },
  {
    id: 'place-bid',
    category: 'Bidding',
    question: 'How do I place a bid on an item?',
    answer:
      'Open any active auction listing and enter an amount higher than the current bid in the Bidding Panel. Bids cannot be placed on Buy-It-Now-only, sold, cancelled, or expired items.',
  },
  {
    id: 'increase-bid',
    category: 'Bidding',
    question: 'Can I increase my bid after placing it?',
    answer:
      'Yes. You can place a new higher bid at any time while the auction is active and before the end time expires.',
  },
  {
    id: 'seller-role',
    category: 'Selling',
    question: 'Why can’t I create a listing?',
    answer:
      'Creating listings requires the SELLER or ADMIN role. Contact an administrator to upgrade your account role from BUYER to SELLER.',
  },
  {
    id: 'edit-delete-listing',
    category: 'Selling',
    question: 'Can I edit or delete a listing after posting it?',
    answer:
      'Before any bids are placed on an active listing, you can edit all fields or delete the listing. Once bids have been placed, pricing and end time are locked for bid integrity—you can still edit the title, description, and images, extend the end time, or cancel the listing.',
  },
  {
    id: 'update-name',
    category: 'Account',
    question: 'How do I update my display name?',
    answer:
      'Go to Account Settings from your dashboard to update your display name or review your assigned role and linked OAuth providers.',
  },
  {
    id: 'reset-password',
    category: 'Account',
    question: 'How do I reset my password?',
    answer:
      'Self-service password reset emails are not enabled on this internal instance. Please contact your FreeBay administrator for password assistance.',
  },
];

const categories = Array.from(new Set(faqs.map((faq) => faq.category)));

export default function HelpPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const filteredFAQs = faqs.filter((faq) => {
    const matchesSearch =
      faq.question.toLowerCase().includes(searchTerm.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !selectedCategory || faq.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  return (
    <main role="main" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Help & Support"
        subtitle="Answers to common questions about bidding, selling, and accounts"
        backHref="/dashboard"
        backLabel="Back to Dashboard"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 sm:p-8 space-y-6">
          <div className="relative">
            <label htmlFor="faq-search" className="sr-only">
              Search frequently asked questions
            </label>
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 w-4 h-4 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="faq-search"
              type="search"
              placeholder="Search for answers..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none transition-colors"
            />
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              aria-pressed={selectedCategory === null}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                selectedCategory === null
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/15'
              }`}
            >
              All Categories
            </button>
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                aria-pressed={selectedCategory === category}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-500/15'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {filteredFAQs.length > 0 ? (
              filteredFAQs.map((faq) => {
                const isExpanded = expandedId === faq.id;
                const panelId = `faq-panel-${faq.id}`;
                return (
                  <div
                    key={faq.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden hover:border-blue-300 dark:hover:border-blue-500/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : faq.id)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-slate-800/60 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 uppercase tracking-wide mb-0.5">
                          {faq.category}
                        </p>
                        <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {faq.question}
                        </p>
                      </div>
                      <ChevronDown
                        aria-hidden="true"
                        className={`w-5 h-5 text-slate-500 dark:text-slate-400 transition-transform shrink-0 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isExpanded && (
                      <div
                        id={panelId}
                        className="px-5 py-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800"
                      >
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                          {faq.answer}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="text-center py-10">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No results found for &ldquo;{searchTerm}&rdquo;. Try different keywords.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-1">
              Need more help?
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Contact a FreeBay administrator for role upgrades, account recovery, or listing issues.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard/settings"
              className="px-4 py-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Account Settings
            </Link>
            <Link
              href="/dashboard"
              className="px-4 py-2.5 bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
