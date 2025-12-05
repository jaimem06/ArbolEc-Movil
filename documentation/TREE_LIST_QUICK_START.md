# Quick Start Guide - Tree List Screen

## What Was Created

### New Module Structure
```
src/modules/tree-list/
├── data/
│   └── treeListService.ts          # API service with pagination & filters
└── presentation/
    ├── components/
    │   ├── TreeCard.tsx             # Individual tree card component
    │   └── FilterModal.tsx          # Filter modal component
    └── screens/
        └── TreeListScreen.tsx       # Main screen with FlatList
```

### Updated Files
- `src/navigation/DrawerNavigator.tsx` - Added TreeList route
- `src/modules/drawer/presentation/components/Drawer.tsx` - Added menu item
- `src/styles/theme.ts` - Added card, border, and accent colors

### Documentation
- `TREE_LIST_IMPLEMENTATION.md` - Complete implementation details

## How to Use

### Access the Screen
1. Open the app
2. Open the drawer menu (☰)
3. Tap "Lista de Árboles"

### Features Available
- **View Trees:** See all 6,000+ tree records with pagination
- **Filter:** Tap filter icon (top right) to search by:
  - Código (tree code)
  - Especie (scientific name)
  - Sitio (site name)
  - Sección (section)
- **Refresh:** Pull down to reload data
- **View Details:** Tap "Ver más detalles" on any card
- **Clear Filters:** Tap "Limpiar" in active filters banner

### Card Information
Each tree card shows:
- **Header:** Code, common name, risk level (color-coded)
- **Species:** Scientific name and family
- **Location:** Site, section, parish
- **Measurements:** DAP, height, maturity
- **Issues:** Diseases, pests, physical problems (if any)
- **Expandable:** Full measurements, characteristics, observations

### Color Coding
- **Risk Levels:**
  - 🔴 Alto (High) - Red
  - 🟠 Medio (Medium) - Orange
  - 🟢 Bajo (Low) - Green
- **Maturity:**
  - 🟢 Adulto (Adult) - Green
  - 🔵 Joven (Young) - Blue
  - 🟣 Maduro (Mature) - Purple

## API Configuration

Ensure your `.env` file has the correct `BASE_URL`:
```
BASE_URL=http://your-api-server:port
```

The endpoint used: `GET /public-reports/data`

## Pagination Settings
- **Items per page:** 20
- **Load trigger:** When scrolling near bottom (50% threshold)
- **Auto-load:** Yes, until no more data available

## Testing Checklist

### Basic Functionality
- [ ] Screen loads from drawer menu
- [ ] Trees display in cards
- [ ] Pagination loads more items on scroll
- [ ] Pull-to-refresh works
- [ ] Filter modal opens
- [ ] Filters can be applied
- [ ] Active filters show banner
- [ ] Filters can be cleared
- [ ] Cards expand/collapse
- [ ] Back to drawer works

### Edge Cases
- [ ] No data state displays
- [ ] No results from filter displays
- [ ] Error state with retry works
- [ ] Loading states show correctly
- [ ] Very long tree names don't break layout
- [ ] Special characters in filters work
- [ ] Network errors are handled

### Performance
- [ ] Smooth scrolling with 100+ items
- [ ] No lag when filtering
- [ ] Refresh doesn't freeze UI
- [ ] Cards expand smoothly

## Troubleshooting

### Screen doesn't appear in drawer
- Check DrawerNavigator.tsx imports
- Verify Drawer.tsx menu items array
- Ensure route name matches exactly

### API errors
- Verify BASE_URL in .env
- Check endpoint accessibility
- Review network logs for error details
- Ensure backend filters are working

### No data showing
- Check API response structure matches `TreeDataItem` interface
- Verify `resultALL` array exists in response
- Check console for errors
- Test API endpoint directly (curl/Postman)

### Cards not displaying correctly
- Verify theme colors are properly defined
- Check for console warnings about undefined properties
- Ensure all TreeDataItem fields are present in API response

### Filters not working
- Verify query parameters are being sent
- Check API supports LIKE search for filter fields
- Review backend filter implementation
- Test filters individually

## Code Examples

### Navigate to Tree List programmatically
```typescript
navigation.navigate('TreeList');
```

### Customize items per page
In `TreeListScreen.tsx`, change:
```typescript
const ITEMS_PER_PAGE = 20;  // Change to desired value
```

### Add more filters
1. Update `TreeFilters` interface in `treeListService.ts`
2. Add input field in `FilterModal.tsx`
3. Update `handleApply` to include new filter

### Customize card colors
In `TreeCard.tsx`, modify:
```typescript
const getRiskColor = (risk: string) => {
  // Add your custom colors
};
```

## Next Steps

Consider adding:
1. **Search bar** for quick code lookup
2. **Sort options** (by code, risk, date)
3. **Detail screen** with full tree information
4. **Map integration** to show tree location
5. **Export functionality** for filtered results
6. **Offline caching** for better performance
7. **Statistics dashboard** for tree data analysis

## Support

For issues or questions:
1. Check `TREE_LIST_IMPLEMENTATION.md` for detailed documentation
2. Review console logs for error messages
3. Verify API endpoint is working correctly
4. Check React Native debugger for component errors

## File Sizes
- Service: ~2KB
- TreeCard: ~10KB
- FilterModal: ~8KB
- TreeListScreen: ~12KB
- Total: ~32KB of new code

## Dependencies
All dependencies are already in your project:
- React Native FlatList (built-in)
- @expo/vector-icons
- react-native-safe-area-context
- Theme system

No additional npm packages required! 🎉
