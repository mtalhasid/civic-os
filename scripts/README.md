# Scripts

This folder contains development and testing scripts.

## Test Scripts

The [`test/`](./test/) folder contains scripts to test individual ML pipeline layers:

- **test-vision.ts** - Test Layer 1 (Vision Gate) and Layer 3 (Vision Analysis)
- **test-detector.ts** - Test Layer 2 (Object Detection)
- **test-pipeline.ts** - Test integrated Layers 1-3
- **test-location.ts** - Test Layer 4 (Location Validation & MLA Assignment)
- **test-ml-upload.ts** - Test complete end-to-end pipeline

## Running Test Scripts

```bash
# Example: Test the vision layer
npx tsx scripts/test/test-vision.ts <image-path>

# Example: Test complete pipeline
npx tsx scripts/test/test-ml-upload.ts <image-path>
```

## Demo Scripts

The [`demo/`](./demo/) folder contains scenario simulators:

- **try-routing.ts** - `npm run try:routing -- <lat> <lng> <category>` routes a point through assignReport
- **try-escalation.ts** - `npm run try:escalation` walks a report through overdue, escalation, acknowledgment, reopen and dispute

## Validation Scripts

The [`validate/`](./validate/) folder contains data validation scripts:

- **validate-ghmc.ts** - Validates `lib/data/ghmc-structure.json` against its schema

## Archived Scripts

The [`archived/`](./archived/) folder contains one-time use scripts that are kept for reference.
