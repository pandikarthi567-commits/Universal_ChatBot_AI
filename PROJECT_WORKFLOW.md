# Universal Chatbot operating workflow

## Configure and start

1. Follow the [Windows quick start](README.md#quick-start-on-windows) to install dependencies and configure the backend environment.
2. Set `OPENAI_API_KEY` in private server configuration. The text and image model IDs can be set with `OPENAI_MODEL` and `OPENAI_IMAGE_MODEL`.
3. Run `.un_all.bat`. Open the URL printed by the launcher and sign in.

## Register an application

1. Create the application from the project workspace.
2. Connect a database with read-only credentials, approve eligible API endpoints, or add project knowledge. Test the source with a known record or document.
3. Give users access through application assignment or ownership. Give external application clients the appropriate project API credential.
4. Select the application in chat. Use the same steps to onboard another application with its own sources.

## Run and verify the chat flow

| Request | Expected behavior |
| --- | --- |
| General question | OpenAI writes a general answer. |
| Project-specific question | Backend checks access, retrieves approved evidence, and uses OpenAI to compose the answer. The response identifies the source. |
| Missing or unavailable project evidence | The chatbot reports the missing data or source failure. |
| Generate Image | OpenAI generates a PNG from the prompt. The chat displays it with a download action. |
| Unauthorized project | Backend rejects the request before attempting retrieval or generation. |

## Call the API

Use `POST /api/chat/:projectCode` with an authorized credential. For text, send a JSON body with `session_id` and `question`. For an image, also send `"mode": "image"`. The image result includes its media type and base64 payload. See [project documentation](PROJECT_DOCUMENTATION.md#api-integration) for API details.

## Check deployment

Run the tests listed in the [README](README.md#verify). With a live OpenAI key, send a general question, verify an application answer against a known source, and generate a downloadable image. Test access with a second application to confirm that each application keeps its own data scope.
