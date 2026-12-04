ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS company_reg_number TEXT;
ALTER TABLE business_profiles ADD COLUMN IF NOT EXISTS vat_number TEXT;

ALTER TABLE kyc_documents ADD COLUMN IF NOT EXISTS company_reg_url TEXT;
ALTER TABLE kyc_documents ADD COLUMN IF NOT EXISTS vat_cert_url TEXT;
