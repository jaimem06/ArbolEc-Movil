import { StyleSheet, Dimensions } from "react-native";
import { colors, spacing, borderRadius, globalTextStyles, typography } from "@styles/theme";

const { width } = Dimensions.get('window');
const scannerSize = width * 0.74; // Marco del escáner ocupará el 74% del ancho
const logoSize = width * 0.75; // El logo ocupa el 75% del ancho de pantalla

export const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background.primary,
    },
    permissionContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background.dark,
        padding: spacing.xl,
    },
    permissionContent: {
        alignItems: 'center',
        width: '100%',
        maxWidth: 400,
    },
    iconContainer: {
        width: 120,
        height: 120,
        borderRadius: 60,
        backgroundColor: 'rgba(160, 230, 126, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: spacing.xl,
    },
    permissionTitle: {
        ...globalTextStyles.heading2,
        color: colors.text.primary,
        textAlign: 'center',
        marginBottom: spacing.md,
    },
    permissionDescription: {
        ...globalTextStyles.bodyMedium,
        color: colors.text.secondary,
        textAlign: 'center',
        marginBottom: spacing['3xl'],
        lineHeight: 22,
    },
    permissionButton: {
        backgroundColor: colors.primary.green,
        paddingVertical: spacing.lg,
        paddingHorizontal: spacing['3xl'],
        borderRadius: borderRadius.lg,
        width: '100%',
        alignItems: 'center',
    },
    permissionButtonText: {
        ...globalTextStyles.button,
        color: colors.primary.dark,
        fontSize: 16,
    },
    message: {
        ...globalTextStyles.bodyMedium,
        textAlign: 'center',
        color: colors.text.primary,
    },
    camera: {
        ...StyleSheet.absoluteFill,
    },
    overlay: {
        ...StyleSheet.absoluteFill,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        top: 0,
        margin: 0,
    },
    logo: {
        width: logoSize,
        height: logoSize,
    },
    scannerFrame: {
        width: scannerSize,
        height: scannerSize,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: spacing.lg,
        top: -40,
    },
    corner: {
        width: 60,
        height: 60,
        position: 'absolute',
        borderColor: colors.primary.green,
    },
    topLeft: {
        top: 0,
        left: 0,
        borderTopWidth: 5,
        borderLeftWidth: 5,
        borderTopLeftRadius: borderRadius.lg,
    },
    topRight: {
        top: 0,
        right: 0,
        borderTopWidth: 5,
        borderRightWidth: 5,
        borderTopRightRadius: borderRadius.lg,
    },
    bottomLeft: {
        bottom: 0,
        left: 0,
        borderBottomWidth: 5,
        borderLeftWidth: 5,
        borderBottomLeftRadius: borderRadius.lg,
    },
    bottomRight: {
        bottom: 0,
        right: 0,
        borderBottomWidth: 5,
        borderRightWidth: 5,
        borderBottomRightRadius: borderRadius.lg,
    },
    scanLine: {
        width: '90%',
        height: 3,
        backgroundColor: colors.primary.green,
        position: 'absolute',
        top: 0,
    },
    instructionsContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: spacing.xl,
    },
    suggestion: {
        ...globalTextStyles.bodyLarge,
        color: colors.text.white,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: spacing.sm,
    },
    suggestionSmall: {
        ...globalTextStyles.bodyMedium,
        color: colors.text.secondary,
        textAlign: 'center',
    },
    reportWithoutQrButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginTop: spacing.xl,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderRadius: borderRadius.full,
        backgroundColor: colors.secondary.mapGlass,
        borderWidth: 1,
        borderColor: colors.border.medium,
    },
    reportWithoutQrText: {
        color: colors.text.white,
        fontSize: typography.fontSize.sm,
        fontWeight: typography.fontWeight.semibold,
    },
});