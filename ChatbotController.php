<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Models\Chatbot;
use Illuminate\Support\Str;

class ChatbotController extends Controller
{
    // Return templates grouped by category
    public function templates()
    {
        $templates = Chatbot::orderBy('category')->get()->groupBy('category');
        return response()->json($templates);
    }

    // Execute a template by id with user input
    public function execute(Request $request, $id)
    {
        $template = Chatbot::find($id);

        if (!$template) {
            return response()->json(['rows' => [['Chat Bot' => 'Template not found.']]], 404);
        }

        $sql = trim($template->sql_query ?? '');

        if ($sql === '') {
            return response()->json(['rows' => [['Chat Bot' => 'No query defined for this template.']]], 400);
        }

        // Only allow SELECT queries for safety
        $sqlLower = ltrim(strtolower($sql));
        if (!Str::startsWith($sqlLower, 'select')) {
            return response()->json(['rows' => [['Chat Bot' => 'Only SELECT queries are allowed.']]], 400);
        }

        // Remove semicolons to prevent invalid characters
        $sql = str_replace(';', '', $sql);

        $bindings = [];
        $value = $request->input('value');

        // Check if input is required
        if ((strpos($sql, '?') !== false || strpos($sql, ':value') !== false) && ($value === null || $value === '')) {
            return response()->json(['rows' => [['Chat Bot' => 'This query requires an input value.']]], 400);
        }

        // Replace :value with ? and bind input
        if (strpos($sql, ':value') !== false) {
            $sql = str_replace(':value', '?', $sql);
        }

        // Bind user input if query contains ?
        if (strpos($sql, '?') !== false) {
            $bindings[] = $value;
        }

        try {
            $rows = DB::select($sql, $bindings);

            // Special handling for "Who borrowed the Item?" query
            if ($template->name === 'Who borrowed the Item?' && empty($rows)) {
                $rows = [['Chat Bot' => "Serial No: $value is not currently issued."]];
            }

            // Ensure at least one row is returned
            if (empty($rows)) {
                $rows = [['Chat Bot' => 'No answer found.']];
            }

            return response()->json(['rows' => $rows]);
        } catch (\Exception $e) {
            // Log the error for debugging
            \Log::error('Chatbot query failed: ' . $e->getMessage());
            return response()->json(['rows' => [['Chat Bot' => 'Query failed to execute.']]]);
        }
    }
}
