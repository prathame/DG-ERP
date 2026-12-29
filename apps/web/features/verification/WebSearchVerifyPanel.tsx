import React from 'react';
import type { VerificationPanelProps } from '../../../../packages/design/verification';
import { ReportLayoutContext } from '../../../../packages/design/reports';
import {
  VerificationSearch,
  VerificationHits,
  VerificationDetail,
} from '../../../../src/features/verification/VerificationContent';

export function WebSearchVerifyPanel(props: VerificationPanelProps) {
  return (
    <ReportLayoutContext.Provider value="web">
      <div className="verification-workspace verification-web">
        <header>
          <p className="record-field-hint">Search & verify</p>
          <h2>Find the full story</h2>
          <p>Look up products, {props.partyPlural.toLowerCase()}, customers and documents.</p>
        </header>
        <VerificationSearch {...props} />
        <div className="verification-browser-columns">
          <section aria-label="Search results">
            <VerificationHits {...props} />
          </section>
          <section aria-label="Selected record" aria-busy={props.loading}>
            <VerificationDetail {...props} />
          </section>
        </div>
      </div>
    </ReportLayoutContext.Provider>
  );
}
