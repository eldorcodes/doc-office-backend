
# Doc Office Backend

Express + LibreOffice backend for conversions:

- **/convert/docx-to-pdf**  (POST file)
- **/convert/pdf-to-docx**  (POST file)
- **/convert/pdf-to-txt**   (POST file)
- **/convert/txt-to-pdf**   (POST file)
- **/edit/merge**           (POST files[]) - merges PDFs
- **/edit/rotate**          (POST file, query/body angle=90)
- **/edit/split**           (POST file, query/body from=1&to=3)

## Local

```bash
npm install
npm run start
# http://localhost:8080
```

## Cloud Run

```bash
gcloud builds submit --tag gcr.io/PROJECT_ID/doc-office-backend:v1
gcloud run deploy doc-office-backend --image gcr.io/PROJECT_ID/doc-office-backend:v1 --platform managed --region us-west1 --allow-unauthenticated
```

> Ensure the service has at least 1 vCPU and adequate memory for LibreOffice conversions.
