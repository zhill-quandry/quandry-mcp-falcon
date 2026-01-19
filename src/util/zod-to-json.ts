/**
 * Minimal Zod to JSON Schema converter.
 * Converts Zod schemas to JSON Schema format for MCP tool definitions.
 */

import { z } from "zod";

type JsonSchema = {
    type?: string;
    properties?: Record<string, JsonSchema>;
    required?: string[];
    items?: JsonSchema;
    description?: string;
    default?: unknown;
    minimum?: number;
    maximum?: number;
    minLength?: number;
    maxLength?: number;
    minItems?: number;
    maxItems?: number;
    enum?: unknown[];
    additionalProperties?: boolean | JsonSchema;
    anyOf?: JsonSchema[];
};

/**
 * Convert a Zod schema to JSON Schema.
 */
export function zodToJsonSchema(schema: z.ZodTypeAny): JsonSchema {
    return processZodType(schema);
}

function processZodType(schema: z.ZodTypeAny): JsonSchema {
    const def = schema._def;

    // Handle optional/nullable wrappers
    if (def.typeName === "ZodOptional") {
        return processZodType(def.innerType);
    }

    if (def.typeName === "ZodNullable") {
        const inner = processZodType(def.innerType);
        return { anyOf: [inner, { type: "null" }] };
    }

    if (def.typeName === "ZodDefault") {
        const inner = processZodType(def.innerType);
        inner.default = def.defaultValue();
        return inner;
    }

    // Handle effects (transforms, refinements)
    if (def.typeName === "ZodEffects") {
        return processZodType(def.schema);
    }

    // Handle pipeline
    if (def.typeName === "ZodPipeline") {
        return processZodType(def.in);
    }

    // Handle string
    if (def.typeName === "ZodString") {
        const result: JsonSchema = { type: "string" };
        if (def.description) {
            result.description = def.description;
        }
        for (const check of def.checks || []) {
            if (check.kind === "min") {
                result.minLength = check.value;
            }
            if (check.kind === "max") {
                result.maxLength = check.value;
            }
        }
        return result;
    }

    // Handle number
    if (def.typeName === "ZodNumber") {
        const result: JsonSchema = { type: "number" };
        if (def.description) {
            result.description = def.description;
        }
        for (const check of def.checks || []) {
            if (check.kind === "min") {
                result.minimum = check.value;
            }
            if (check.kind === "max") {
                result.maximum = check.value;
            }
            if (check.kind === "int") {
                result.type = "integer";
            }
        }
        return result;
    }

    // Handle boolean
    if (def.typeName === "ZodBoolean") {
        const result: JsonSchema = { type: "boolean" };
        if (def.description) {
            result.description = def.description;
        }
        return result;
    }

    // Handle array
    if (def.typeName === "ZodArray") {
        const result: JsonSchema = {
            type: "array",
            items: processZodType(def.type),
        };
        if (def.description) {
            result.description = def.description;
        }
        if (def.minLength !== null) {
            result.minItems = def.minLength.value;
        }
        if (def.maxLength !== null) {
            result.maxItems = def.maxLength.value;
        }
        return result;
    }

    // Handle object
    if (def.typeName === "ZodObject") {
        const shape = def.shape();
        const properties: Record<string, JsonSchema> = {};
        const required: string[] = [];

        for (const [key, value] of Object.entries(shape)) {
            const zodValue = value as z.ZodTypeAny;
            properties[key] = processZodType(zodValue);

            // Add description from the original type if present
            if (zodValue._def.description) {
                properties[key]!.description = zodValue._def.description;
            }

            // Check if required
            if (!isOptional(zodValue)) {
                required.push(key);
            }
        }

        const result: JsonSchema = {
            type: "object",
            properties,
        };

        if (required.length > 0) {
            result.required = required;
        }

        if (def.description) {
            result.description = def.description;
        }

        // Handle strict mode
        if (def.unknownKeys === "strict") {
            result.additionalProperties = false;
        }

        return result;
    }

    // Handle enum
    if (def.typeName === "ZodEnum") {
        const result: JsonSchema = {
            type: "string",
            enum: def.values,
        };
        if (def.description) {
            result.description = def.description;
        }
        return result;
    }

    // Handle literal
    if (def.typeName === "ZodLiteral") {
        const value = def.value;
        const result: JsonSchema = {
            type: typeof value as string,
            enum: [value],
        };
        if (def.description) {
            result.description = def.description;
        }
        return result;
    }

    // Handle union
    if (def.typeName === "ZodUnion") {
        return {
            anyOf: def.options.map((opt: z.ZodTypeAny) => processZodType(opt)),
        };
    }

    // Handle any/unknown
    if (def.typeName === "ZodAny" || def.typeName === "ZodUnknown") {
        return {};
    }

    // Fallback
    return {};
}

/**
 * Check if a Zod type is optional.
 */
function isOptional(schema: z.ZodTypeAny): boolean {
    const def = schema._def;

    if (def.typeName === "ZodOptional") {
        return true;
    }

    if (def.typeName === "ZodDefault") {
        return true;
    }

    if (def.typeName === "ZodEffects") {
        return isOptional(def.schema);
    }

    return false;
}
