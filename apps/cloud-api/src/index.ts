import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyResultV2,
  Context,
} from "aws-lambda";

import { buildDefaultDependencies, createApp } from "./server";

const app = createApp(buildDefaultDependencies());

export const handler = async (
  event: APIGatewayProxyEventV2,
  _context: Context,
): Promise<APIGatewayProxyResultV2> => app.handleRequest(event);
