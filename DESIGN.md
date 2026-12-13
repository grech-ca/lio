# Lio interface design

Use the visual style of a spacious Apple product page.
Keep the interface simple.

## Layout

1. Put the primary task first.
2. Use one main heading on each page.
3. Set the maximum width of a form to 720 px.
4. Use a minimum side margin of 24 px on small screens.
5. Keep 8 px between a label and its field.
6. Keep 24 px between fields.
7. Keep 48 to 80 px between sections.
8. Use white space to separate groups.
9. If a boundary is necessary, use a thin gray line.
10. Do not put each section in a separate box.

## Color and type

1. Use a white background.
2. Use the ink color for headings and primary text.
3. Use the muted color for secondary text.
4. Use the surface color for secondary controls.
5. Use the color definitions in `src/styles.css`.
6. Do not use gradients, decorative shadows, or accent colors.
7. Use the system font.
8. Use sentence case for headings and labels.
9. Use a minimum size of 16 px for body text.
10. Align prices to the right.
11. Use digits of equal width for prices.

## Controls

1. Give each task one primary action.
2. Use white text on a black primary button.
3. Start each button label with a verb.
4. Keep each control at least 44 px high.
5. Keep the keyboard focus indicator visible.
6. Show each status with text.
7. Put each error message next to the applicable field.
8. Tell the user how to correct the error.
9. Keep user input after an error.
10. Use Tailwind CSS for styles.
11. Use Class Variance Authority for component variants.

## Checks

1. Examine each variant in Storybook.
2. Check the keyboard sequence with the Tab key.
3. Check the interface at widths of 375 px and 1440 px.
4. Check long supplier names and large prices.
5. Check the contrast ratio of body text against its background.
6. Make sure that this ratio is at least 4.5 to 1.
7. If a control starts a request, check the loading state and the error state.
