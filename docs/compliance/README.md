---
TITLE: Compliance
AI_CONTEXT: Load when regulatory requirements apply (GDPR, HIPAA, SOC2, PCI).
DEPENDENCIES: []
TECH: [domain]
STATUS: not-implemented
---

# Compliance

No compliance requirements are currently applicable.

## When to Add Compliance Docs

Create subfolders here when the project needs to comply with regulations:
- **GDPR:** Data processing, consent management, right to erasure, DPA
- **HIPAA:** PHI handling, BAA requirements, encryption
- **SOC 2:** Security controls, audit logging, access management
- **PCI DSS:** Payment card data handling (usually covered by Stripe)

## File Structure

```
compliance/
├── gdpr/
│   └── README.md
├── data-retention/
│   └── README.md
```
