import React from 'react';

/**
 * Clean Viber brand icon (speech bubble with handset & signal waves).
 */
export default function ViberIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.5 11.2c0 4.6-3.7 8.1-8.5 8.1-.9 0-1.9-.1-2.7-.4L5 20.8l.9-3.9c-1.5-1.5-2.4-3.5-2.4-5.7C3.5 6.6 7.2 3.2 12 3.2s8.5 3.4 8.5 8z" />
      <path d="M9.6 8.6c-.4-.3-.9-.2-1.2.2-.5.6-.4 1.6.3 2.8.8 1.3 1.9 2.3 3.2 3.1 1.2.7 2.2.8 2.8.3.4-.3.5-.8.2-1.2l-.9-.9c-.3-.3-.8-.3-1.1 0l-.5.5c-.6-.3-1.3-1-1.7-1.7l.5-.5c.3-.3.3-.8 0-1.1l-.9-.9z" />
      <path d="M13.5 7.2c1.2.2 2.2 1.2 2.4 2.4" />
    </svg>
  );
}
