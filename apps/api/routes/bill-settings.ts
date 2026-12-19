import { Router } from 'express';
import { pool } from '../pg-db';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { DEFAULT_BILL_UNITS, normalizeBillUnits } from '../../../shared/billUnits';
import { handleApiError } from '../utils/http-error';
import { generateUpiQrBase64 } from '../utils/upiQr';

const router = Router();

const DEFAULTS = {
  logoBase64: null,
  primaryColor: '#F27D26',
  tagline: null,
  invoicePrefix: null,
  challanPrefix: null,
  bankAccountName: null,
  bankAccountNumber: null,
  bankName: null,
  bankBranch: null,
  bankIfsc: null,
  bankUpiId: null,
  bankUpiQrBase64: null,
  termsAndConditions: null,
  signatoryName: null,
  signatoryDesignation: null,
  signatureBase64: null,
  showRewards: true,
  showBarcode: true,
  showWarranty: true,
  showGst: true,
  showHsnSac: true, // deprecated alias of showGst
  footerText: 'Powered by Dhandho Management',
  invoiceTemplateStyle: 'modern' as const,
  /** Restaurant guest bills: GST off by default until owner enables. */
  hospChargeGst: false,
  hospPricesIncludeGst: true,
  fssaiLicense: null as string | null,
  billUnits: [...DEFAULT_BILL_UNITS] as string[],
  whatsappInvoiceTemplate: null as string | null,
};

/** Prefer showGst; legacy clients still send showHsnSac. */
function resolveShowGst(body: Record<string, unknown>, fallback = true): boolean {
  if (typeof body.showGst === 'boolean') return body.showGst;
  if (typeof body.showHsnSac === 'boolean') return body.showHsnSac;
  return fallback;
}

function normalizeInvoiceTemplateStyle(v: unknown): 'modern' | 'classic' | 'minimal' {
  return v === 'classic' || v === 'minimal' || v === 'modern' ? v : 'modern';
}

function normalizeFssai(v: unknown): string | null {
  const s = String(v ?? '').trim();
  return s || null;
}

function rowToResponse(row: Record<string, unknown>) {
  return {
    logoBase64: row.logo_base64 ?? null,
    primaryColor: (row.primary_color as string) || '#F27D26',
    tagline: row.tagline ?? null,
    invoicePrefix: row.invoice_prefix ?? null,
    challanPrefix: row.challan_prefix ?? null,
    bankAccountName: row.bank_account_name ?? null,
    bankAccountNumber: row.bank_account_number ?? null,
    bankName: row.bank_name ?? null,
    bankBranch: row.bank_branch ?? null,
    bankIfsc: row.bank_ifsc ?? null,
    bankUpiId: row.bank_upi_id ?? null,
    bankUpiQrBase64: row.bank_upi_qr_base64 ?? null,
    termsAndConditions: row.terms_and_conditions ?? null,
    signatoryName: row.signatory_name ?? null,
    signatoryDesignation: row.signatory_designation ?? null,
    signatureBase64: row.signature_base64 ?? null,
    showRewards: row.show_rewards !== false,
    showBarcode: row.show_barcode !== false,
    showWarranty: row.show_warranty !== false,
    // Column remains show_hsn_sac; API exposes showGst (HSN clubbed into GST)
    showGst: row.show_hsn_sac !== false,
    showHsnSac: row.show_hsn_sac !== false,
    footerText: (row.footer_text as string) || 'Powered by Dhandho Management',
    invoiceTemplateStyle: normalizeInvoiceTemplateStyle(row.invoice_template_style),
    hospChargeGst: row.hosp_charge_gst === true,
    hospPricesIncludeGst: row.hosp_prices_include_gst !== false,
    fssaiLicense: (row.fssai_license as string) || null,
    billUnits: normalizeBillUnits(row.bill_units),
    whatsappInvoiceTemplate: (row.whatsapp_invoice_template as string) || null,
  };
}

router.get('/api/settings/bill', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const { rows } = await pool.query('SELECT * FROM bill_settings WHERE tenant_id = $1', [tenantId]);
    const payload = rows[0] ? rowToResponse(rows[0]) : { ...DEFAULTS };
    // Staff/Warehouse may load branding for print, but must not read bank/UPI PII
    const role = req.user?.role || '';
    const canSeeBank = ['Admin', 'Super Admin', 'super_admin', 'Manager'].includes(role);
    if (!canSeeBank) {
      payload.bankAccountName = null;
      payload.bankAccountNumber = null;
      payload.bankName = null;
      payload.bankBranch = null;
      payload.bankIfsc = null;
      payload.bankUpiId = null;
      payload.bankUpiQrBase64 = null;
    }
    res.json(payload);
  } catch (err) {
    return handleApiError(req, res, err, 'Failed to load bill settings');
  }
});

router.put('/api/settings/bill', authMiddleware, async (req: AuthRequest, res) => {
  try {
    const tenantId = req.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant ID required' });

    const role = req.user?.role;
    if (!role || !['Admin', 'Super Admin', 'super_admin'].includes(role)) {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const requestBody = req.body;

    if (requestBody.primaryColor && !/^#[0-9a-fA-F]{6}$/.test(requestBody.primaryColor)) {
      return res.status(400).json({ error: 'Invalid color format. Use hex like #FF6600' });
    }
    if (requestBody.logoBase64) {
      if (
        !/^data:image\/(jpeg|png|webp|gif);base64,/.test(requestBody.logoBase64) ||
        requestBody.logoBase64.length > 700_000
      ) {
        return res.status(400).json({ error: 'Logo must be JPEG, PNG, WebP or GIF under 500KB' });
      }
    }
    if (requestBody.signatureBase64) {
      if (
        !/^data:image\/(jpeg|png|webp|gif);base64,/.test(requestBody.signatureBase64) ||
        requestBody.signatureBase64.length > 700_000
      ) {
        return res.status(400).json({ error: 'Signature must be JPEG, PNG, WebP or GIF under 500KB' });
      }
    }
    if (
      requestBody.signatureBase64 &&
      (!requestBody.signatureBase64.startsWith('data:image/') || requestBody.signatureBase64.length > 700_000)
    ) {
      return res.status(400).json({ error: 'Signature must be a valid image under 500KB' });
    }
    if (requestBody.invoicePrefix && requestBody.invoicePrefix.length > 20) {
      return res.status(400).json({ error: 'Invoice prefix max 20 characters' });
    }
    if (requestBody.termsAndConditions && requestBody.termsAndConditions.length > 2000) {
      return res.status(400).json({ error: 'Terms & Conditions max 2000 characters' });
    }
    if (requestBody.fssaiLicense != null && String(requestBody.fssaiLicense).length > 64) {
      return res.status(400).json({ error: 'FSSAI license max 64 characters' });
    }

    const invoiceTemplateStyle = normalizeInvoiceTemplateStyle(requestBody.invoiceTemplateStyle);
    const hospChargeGst = requestBody.hospChargeGst === true;
    const hospPricesIncludeGst =
      typeof requestBody.hospPricesIncludeGst === 'boolean' ? requestBody.hospPricesIncludeGst : true;
    const fssaiLicense = requestBody.fssaiLicense !== undefined ? normalizeFssai(requestBody.fssaiLicense) : null;
    const billUnitsProvided = requestBody.billUnits !== undefined;
    const billUnits = normalizeBillUnits(requestBody.billUnits);
    const whatsappTemplateProvided = requestBody.whatsappInvoiceTemplate !== undefined;
    const whatsappInvoiceTemplate = whatsappTemplateProvided ? requestBody.whatsappInvoiceTemplate || null : null;
    const bankUpiId = requestBody.bankUpiId ?? null;
    const bankAccountName = requestBody.bankAccountName ?? null;
    const bankUpiQrBase64 = bankUpiId ? await generateUpiQrBase64(bankUpiId, bankAccountName) : null;

    const { rows } = await pool.query(
      `
      INSERT INTO bill_settings (
        tenant_id, logo_base64, primary_color, tagline,
        invoice_prefix, challan_prefix,
        bank_account_name, bank_account_number, bank_name, bank_branch, bank_ifsc, bank_upi_id, bank_upi_qr_base64,
        terms_and_conditions, signatory_name, signatory_designation, signature_base64,
        show_rewards, show_barcode, show_warranty, show_hsn_sac, footer_text, invoice_template_style,
        hosp_charge_gst, hosp_prices_include_gst, fssai_license, bill_units, whatsapp_invoice_template, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$28::jsonb,$30, NOW())
      ON CONFLICT (tenant_id) DO UPDATE SET
        logo_base64 = $2, primary_color = $3, tagline = $4,
        invoice_prefix = $5, challan_prefix = $6,
        bank_account_name = $7, bank_account_number = $8, bank_name = $9, bank_branch = $10, bank_ifsc = $11, bank_upi_id = $12, bank_upi_qr_base64 = $13,
        terms_and_conditions = $14, signatory_name = $15, signatory_designation = $16, signature_base64 = $17,
        show_rewards = $18, show_barcode = $19, show_warranty = $20, show_hsn_sac = $21, footer_text = $22,
        invoice_template_style = $23,
        hosp_charge_gst = $24,
        hosp_prices_include_gst = $25,
        fssai_license = CASE WHEN $27::boolean THEN $26 ELSE bill_settings.fssai_license END,
        bill_units = CASE WHEN $29::boolean THEN $28::jsonb ELSE bill_settings.bill_units END,
        whatsapp_invoice_template = CASE WHEN $31::boolean THEN $30 ELSE bill_settings.whatsapp_invoice_template END,
        updated_at = NOW()
      RETURNING *
    `,
      [
        tenantId,
        requestBody.logoBase64 ?? null,
        requestBody.primaryColor || '#F27D26',
        requestBody.tagline ?? null,
        requestBody.invoicePrefix ?? null,
        requestBody.challanPrefix ?? null,
        bankAccountName,
        requestBody.bankAccountNumber ?? null,
        requestBody.bankName ?? null,
        requestBody.bankBranch ?? null,
        requestBody.bankIfsc ?? null,
        bankUpiId,
        bankUpiQrBase64,
        requestBody.termsAndConditions ?? null,
        requestBody.signatoryName ?? null,
        requestBody.signatoryDesignation ?? null,
        requestBody.signatureBase64 ?? null,
        requestBody.showRewards !== false,
        requestBody.showBarcode !== false,
        requestBody.showWarranty !== false,
        resolveShowGst(requestBody, true),
        requestBody.footerText || 'Powered by Dhandho Management',
        invoiceTemplateStyle,
        hospChargeGst,
        hospPricesIncludeGst,
        fssaiLicense,
        requestBody.fssaiLicense !== undefined,
        JSON.stringify(billUnits),
        billUnitsProvided,
        whatsappInvoiceTemplate,
        whatsappTemplateProvided,
      ],
    );

    res.json(rowToResponse(rows[0]));
  } catch (err) {
    return handleApiError(req, res, err, 'Failed to save bill settings');
  }
});

export default router;
