import React from 'react';
import { View, Image, TouchableOpacity, ScrollView, StyleSheet, Text } from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, spacing, borderRadius, shadows } from '@styles/theme';

interface PhotoGalleryProps {
  photos: string[];
  onTakePhoto: () => void;
  onPickImage?: () => void;
  onDeletePhoto: (uri: string) => void;
  maxPhotos?: number;
}

const PhotoGallery = React.memo(({
  photos,
  onTakePhoto,
  onPickImage,
  onDeletePhoto,
  maxPhotos = 10,
}: PhotoGalleryProps) => {
  const canAddMore = photos.length < maxPhotos;

  const isServerPhoto = (uri: string) => {
    return uri.startsWith('http://') || uri.startsWith('https://');
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Fotos ({photos.length}/{maxPhotos})</Text>
        {photos.length > 0 && (
          <Text style={styles.hint}>
            Toca una foto para eliminarla
          </Text>
        )}
      </View>

      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Existing photos */}
        {photos.map((uri, index) => (
          <View key={uri} style={styles.photoContainer}>
            <Image source={{ uri }} style={styles.photo} />
            
            {/* Server photo indicator */}
            {isServerPhoto(uri) && (
              <View style={styles.serverBadge}>
                <MaterialCommunityIcons name="cloud-check" size={12} color="#fff" />
              </View>
            )}
            
            {/* Delete button */}
            <TouchableOpacity
              style={styles.deleteButton}
              onPress={() => onDeletePhoto(uri)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <MaterialIcons name="close" size={16} color="#fff" />
            </TouchableOpacity>
          </View>
        ))}

        {/* Add photo buttons */}
        {canAddMore && (
          <>
            <TouchableOpacity style={styles.addButton} onPress={onTakePhoto}>
              <MaterialIcons name="camera-alt" size={24} color={colors.primary.green} />
              <Text style={styles.addButtonText}>Cámara</Text>
            </TouchableOpacity>

            {onPickImage && (
              <TouchableOpacity style={styles.addButton} onPress={onPickImage}>
                <MaterialIcons name="photo-library" size={24} color={colors.primary.green} />
                <Text style={styles.addButtonText}>Galería</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
});

export default PhotoGallery;

const styles = StyleSheet.create({
  container: {
    marginVertical: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text.primary,
  },
  hint: {
    fontSize: 11,
    color: colors.text.secondary,
    fontStyle: 'italic',
  },
  scrollContent: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingRight: spacing.md,
  },
  photoContainer: {
    position: 'relative',
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    ...shadows.sm,
  },
  photo: {
    width: 80,
    height: 100,
    borderRadius: borderRadius.md,
  },
  serverBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: colors.accent.blue,
    borderRadius: borderRadius.full,
    padding: 4,
  },
  deleteButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: colors.status.error,
    borderRadius: borderRadius.full,
    padding: 4,
  },
  addButton: {
    width: 80,
    height: 100,
    borderRadius: borderRadius.md,
    borderWidth: 2,
    borderColor: colors.primary.green + '40',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.primary.dark + '30',
  },
  addButtonText: {
    fontSize: 10,
    color: colors.primary.green,
    marginTop: spacing.xs,
  },
});
