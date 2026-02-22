import {
  DynamoDBClient,
  type DynamoDBClientConfig,
} from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  QueryCommand,
  ScanCommand,
  TransactWriteCommand,
  type GetCommandInput,
  type PutCommandInput,
  type UpdateCommandInput,
  type DeleteCommandInput,
  type QueryCommandInput,
  type ScanCommandInput,
  type TransactWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";

import type { CloudApiConfig } from "../config";

export type DynamoDocClient = DynamoDBDocumentClient;

export const createDynamoClient = (config: CloudApiConfig): DynamoDocClient => {
  const clientConfig: DynamoDBClientConfig = {
    region: config.region,
  };
  if (config.dynamoEndpoint) {
    clientConfig.endpoint = config.dynamoEndpoint;
  }
  const client = new DynamoDBClient(clientConfig);
  return DynamoDBDocumentClient.from(client, {
    marshallOptions: {
      removeUndefinedValues: true,
    },
  });
};

export const getItem = async (
  client: DynamoDocClient,
  input: GetCommandInput,
) => client.send(new GetCommand(input));

export const putItem = async (
  client: DynamoDocClient,
  input: PutCommandInput,
) => client.send(new PutCommand(input));

export const updateItem = async (
  client: DynamoDocClient,
  input: UpdateCommandInput,
) => client.send(new UpdateCommand(input));

export const deleteItem = async (
  client: DynamoDocClient,
  input: DeleteCommandInput,
) => client.send(new DeleteCommand(input));

export const queryItems = async (
  client: DynamoDocClient,
  input: QueryCommandInput,
) => client.send(new QueryCommand(input));

export const scanItems = async (
  client: DynamoDocClient,
  input: ScanCommandInput,
) => client.send(new ScanCommand(input));

export const transactWrite = async (
  client: DynamoDocClient,
  input: TransactWriteCommandInput,
) => client.send(new TransactWriteCommand(input));
