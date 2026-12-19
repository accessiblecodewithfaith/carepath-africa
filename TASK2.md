I put the GRID3 Nigeria health facilities CSV at data/raw/FILENAME.csv.

1\. Read the first few rows and list the column names.

2\. Update scripts/prepare-facilities.ts to map the real GRID3 columns to our schema: name, level (map GRID3 facility type/level values to primary/secondary/tertiary, null if unclear), type, ownership, lga, lat, lng, source = "GRID3 NGA Health Facilities" + version, sourceRecordId = the GRID3 unique ID column. Filter to Lagos State only. Use null for anything unknown, never guess.

3\. Run it to regenerate data/facilities.json, replacing the SAMPLE entries.

4\. Print how many Lagos facilities we got, counts by level and by LGA, and how many have missing level or coordinates.

5\. Make sure facility matching still works with the real data and that the LGA names match lga-centroids.json (fix spelling differences).

