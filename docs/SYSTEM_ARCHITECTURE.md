# System Architecture — CloudEagle AI-Generated Integration Builder

## Overview

CloudEagle AI-Generated Integration Builder is a multi-tier enterprise SaaS platform designed to convert untrusted external API documentation (URLs or OpenAPI 3.x JSON/YAML specs) into validated, sandbox-tested, production-ready TypeScript integrations.

## End-to-End Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Frontend (React 19 + TypeScript + Vite + Tailwind + Monaco)"]
        UI_Dash["Main Dashboard & Integrations"]
        UI_Wiz["5-Step Integration Wizard"]
        UI_Code["Monaco Code Workspace"]
        UI_Test["Sandbox Testing Center"]
        UI_Sec["Security Center"]
        UI_Deploy["Production Deployment Gate"]
    end

    subgraph API["Control Plane API (Node.js + Express + TypeScript + Zod)"]
        MW_Auth["Auth & RBAC Middleware"]
        Route_Doc["/api/documentation/analyze"]
        Route_Gen["/api/integrations/:id/generate"]
        Route_Test["/api/integrations/:id/tests & /sandbox"]
        Route_Sec["/api/security/checks & /ssrf-test"]
        Route_Dep["/api/integrations/:id/deploy & /rollback"]
    end

    subgraph Security["Zero-Trust Security Layer"]
        SSRF["SSRF Guard (IP/DNS/Metadata Blocker)"]
        Sanitizer["Prompt Injection Sanitizer"]
        StaticAST["TypeScript Compiler & Static AST Analyzer"]
        Vault["KMS / Vault Secret Reference Resolver"]
    end

    subgraph AI["AI & Synthesis Engine"]
        OpenAPI["Deterministic OpenAPI Parser"]
        RAG["RAG & Preset Spec Extractor"]
        LLM["Provider-Independent LLM Adapter (Mock / OpenAI / Anthropic / Gemini)"]
        CodeGen["Template + IR TypeScript Code Generator"]
    end

    subgraph Execution["Async Workers & Persistence"]
        Queue["BullMQ + Redis Job Queue (with In-Process Fallback)"]
        Sandbox["Isolated Ephemeral Sandbox Container (node:22-alpine, network_mode: none)"]
        PG["PostgreSQL 16 (11 Tables + Audit Trail)"]
    end

    Client -->|"HTTPS / JSON"| MW_Auth
    MW_Auth --> Route_Doc & Route_Gen & Route_Test & Route_Sec & Route_Dep
    Route_Doc --> SSRF --> Sanitizer --> OpenAPI & RAG --> PG
    Route_Gen --> Queue --> LLM --> CodeGen --> StaticAST --> PG
    Route_Test --> Sandbox --> PG
    Route_Sec --> StaticAST & SSRF & Sanitizer
    Route_Dep --> Vault --> PG
```

## Core Architectural Principles

1. **Zero-Trust Code Generation**: AI-generated code is treated as untrusted input until it passes strict TypeScript AST validation, static security scanning, and 10 sandbox checks.
2. **Secret-Reference Isolation**: Third-party SaaS tokens are never persisted in plaintext in PostgreSQL, never transmitted to the frontend, and never embedded into generated TypeScript files. Only `vault://` KMS references are stored.
3. **Deterministic First, LLM Second**: Structured OpenAPI/Swagger specifications are parsed deterministically. LLMs are used strictly for unstructured documentation understanding, capability mapping, and code refinement—always validated against Zod schemas.
4. **Sandbox-First Default**: Every newly created integration defaults to `SANDBOX` with isolated mock/test credentials. Production deployment routes reject promotion requests with HTTP `403` unless sandbox validation and security scans pass and explicit human approval is recorded.
5. **Graceful Demo Resilience**: PostgreSQL (`schema.sql`) and Redis/BullMQ run natively via `docker-compose.yml`, while an automatic persistent local store + Mock AI Synthesizer ensure the entire platform remains 100% interactive without external cloud dependencies.
