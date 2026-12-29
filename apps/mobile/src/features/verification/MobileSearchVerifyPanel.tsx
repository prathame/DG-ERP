import React from 'react';
import type { VerificationPanelProps } from '../../../../../packages/design/verification';
import { ReportLayoutContext } from '../../../../../packages/design/reports';
import {
  VerificationSearch,
  VerificationHits,
  VerificationDetail,
} from '../../../../../src/features/verification/VerificationContent';

export function MobileSearchVerifyPanel(props: VerificationPanelProps) {
  const hasDetail = !!(props.result || props.partyDetail || props.staffDetail || props.notFound);
  return (
    <ReportLayoutContext.Provider value="mobile">
      <div className="verification-workspace verification-mobile">
        <header>
          <h2>Search & verify</h2>
          <p className="record-field-hint">Scan a barcode or find a record.</p>
        </header>
        {hasDetail ? (
          <>
            <div className="business-actions">
              <button type="button" onClick={() => props.onQueryChange(props.query)}>
                Back to search
              </button>
              {props.showScan && (
                <button type="button" onClick={props.onScan}>
                  Scan another barcode
                </button>
              )}
            </div>
            <section aria-label="Selected record">
              <VerificationDetail {...props} />
            </section>
          </>
        ) : (
          <>
            <VerificationSearch {...props} />
            <section aria-label="Search results" aria-busy={props.loading}>
              <VerificationHits {...props} />
            </section>
          </>
        )}
      </div>
    </ReportLayoutContext.Provider>
  );
}
