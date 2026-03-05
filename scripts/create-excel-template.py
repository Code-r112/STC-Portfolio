#!/usr/bin/env python3
"""
create-excel-template.py
Generates the master products-template.xlsx file.
Updated to include 'sku' and 'mpn' columns for enhanced JSON-LD SEO.
"""

import pandas as pd
import os

def create_template():
    # Define the output path
    output_file = os.path.join(os.path.dirname(__file__), '..', 'products-template.xlsx')

    # 1. Define Products Sheet Columns (Added sku and mpn at the end)
    products_columns = [
        'product_id', 'product_name', 'brand', 'category_path', 'short_description',
        'price', 'show_price', 'hero_image', 'gallery_images', 'template',
        'tab_1_enabled', 'tab_1_name', 'tab_1_content',
        'tab_2_enabled', 'tab_2_name', 'tab_2_content',
        'tab_3_enabled', 'tab_3_name', 'tab_3_content',
        'tab_4_enabled', 'tab_4_name', 'tab_4_content',
        'tab_5_enabled', 'tab_5_name', 'tab_5_content',
        'seo_title', 'seo_description', 'seo_keywords',
        'is_active', 'is_featured', 'display_order',
        'slug', 'promo_badge', 'filter_categories',
        'sku', 'mpn', 'condition', 'availability'  # <-- Added condition and availability
    ]

    # 2. Define Categories Sheet Columns
    categories_columns = [
        'brand', 'category_path', 'category_image', 'category_description',
        'is_active', 'seo_title', 'seo_description', 'brand_categories'
    ]

    # Create empty DataFrames
    df_products = pd.DataFrame(columns=products_columns)
    df_categories = pd.DataFrame(columns=categories_columns)

    # 3. Define Instructions Sheet
    instructions_data = {
        "Instructions": [
            "EXCEL TEMPLATE INSTRUCTIONS",
            "",
            "1. PRODUCTS SHEET",
            "   - Contains all product information.",
            "   - sku: Your internal stock keeping unit (optional).",
            "   - mpn: Manufacturer Part Number. Highly recommended for Google SEO.",
            "   - condition: 'New', 'Refurbished', 'Used', or 'Damaged' (Defaults to New if blank).",
            "   - availability: 'In Stock', 'Out of Stock', 'PreOrder', 'BackOrder' (Defaults to In Stock if blank).",
            "   - show_price: Set to 'yes' to show price, 'no' to hide price and remove 'Offer' from Google JSON-LD.",
            "   - template: Type the name of a custom HTML file in your templates folder (e.g., 'custom-layout'). Leave blank or type 'default' for standard.",
            "",
            "2. CATEGORIES SHEET",
            "   - Contains category image mappings, SEO overrides, and brand filter tags.",
            "   - category_path dictates your site hierarchy (e.g., 'Shoes > Sneakers')."
        ]
    }
    df_instructions = pd.DataFrame(instructions_data)

    # Write to Excel
    print(f"Generating template at: {output_file}")
    
    # Use pandas ExcelWriter to create multiple sheets
    with pd.ExcelWriter(output_file, engine='xlsxwriter') as writer:
        df_instructions.to_excel(writer, sheet_name='Instructions', index=False, header=False)
        df_categories.to_excel(writer, sheet_name='Categories', index=False)
        df_products.to_excel(writer, sheet_name='Products', index=False)
        
        # Formatting to make headers bold and adjust column widths
        workbook = writer.book
        header_format = workbook.add_format({'bold': True, 'bg_color': '#D3D3D3', 'border': 1})
        
        # Format Products Sheet
        worksheet_prod = writer.sheets['Products']
        for col_num, value in enumerate(df_products.columns.values):
            worksheet_prod.write(0, col_num, value, header_format)
            worksheet_prod.set_column(col_num, col_num, 20)  # Set width to 20
            
        # Format Categories Sheet
        worksheet_cat = writer.sheets['Categories']
        for col_num, value in enumerate(df_categories.columns.values):
            worksheet_cat.write(0, col_num, value, header_format)
            worksheet_cat.set_column(col_num, col_num, 25)

        # Format Instructions Sheet
        worksheet_inst = writer.sheets['Instructions']
        worksheet_inst.set_column(0, 0, 100)

    print("✅ Successfully generated products-template.xlsx with 'sku' and 'mpn' columns!")

if __name__ == "__main__":
    create_template()