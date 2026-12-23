#!/usr/bin/env node
import { createTrackPinMcpServer } from "../src/server.mjs";

const server = createTrackPinMcpServer();
server.startStdio(process.stdin, process.stdout);
