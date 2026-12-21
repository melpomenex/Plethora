// Copyright 2026 Plethora
// SPDX-License-Identifier: Apache-2.0
//
// Unit tests for the model registry catalog. These run as plain JVM JUnit tests
// (no Android device needed) because TtsModelRegistry is pure data.

package com.plethora.androidtts

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TtsModelRegistryTest {

    @Test
    fun `kitten-nano is the default and first in catalog`() {
        assertEquals("kitten-nano", TtsModelRegistry.KITTEN_NANO.id)
        assertTrue(TtsModelRegistry.KITTEN_NANO.isDefault)
        assertEquals(TtsModelRegistry.KITTEN_NANO, TtsModelRegistry.ALL.first())
        assertEquals(TtsModelRegistry.KITTEN_NANO, TtsModelRegistry.fallbackDefault)
    }

    @Test
    fun `kokoro is optional v1_0 with 54 verified voices`() {
        assertEquals("kokoro-int8-multi-lang-v1_0", TtsModelRegistry.KOKORO.id)
        assertFalse(TtsModelRegistry.KOKORO.isDefault)
        assertEquals(54, TtsModelRegistry.KOKORO.voices.size)
        assertEquals("af_bella", TtsModelRegistry.KOKORO.voices[2].name)
        assertEquals("af_heart", TtsModelRegistry.KOKORO.voices[3].name)
        assertEquals("am_michael", TtsModelRegistry.KOKORO.voices[16].name)
        assertEquals("em_santa", TtsModelRegistry.KOKORO.voices[53].name)
    }

    @Test
    fun `byId resolves known and legacy models`() {
        assertNotNull(TtsModelRegistry.byId("kitten-nano"))
        assertNotNull(TtsModelRegistry.byId("kokoro-int8-multi-lang-v1_0"))
        assertNotNull(TtsModelRegistry.byId("kokoro-en-v0_19"))
        assertNull(TtsModelRegistry.byId("does-not-exist"))
    }

    @Test
    fun `kitten maps to kitten kind, kokoro maps to kokoro kind`() {
        assertEquals(TtsModelKind.KITTEN, TtsModelRegistry.KITTEN_NANO.kind)
        assertEquals(TtsModelKind.KOKORO, TtsModelRegistry.KOKORO.kind)
    }

    @Test
    fun `kind serializes to lowercase strings`() {
        assertEquals("kitten", TtsModelKind.KITTEN.serial)
        assertEquals("kokoro", TtsModelKind.KOKORO.serial)
        assertEquals(TtsModelKind.KITTEN, TtsModelKind.fromSerial("kitten"))
        assertNull(TtsModelKind.fromSerial("unknown"))
    }

    @Test
    fun `every model declares a non-empty voice roster`() {
        for (m in TtsModelRegistry.ALL) {
            assertTrue("model ${m.id} has no voices", m.voices.isNotEmpty())
        }
    }

    @Test
    fun `every model has at least one asset file`() {
        for (m in TtsModelRegistry.ALL) {
            assertTrue("model ${m.id} has no files", m.files.isNotEmpty())
            assertTrue("model ${m.id} download size <= 0", m.files.sumOf { it.sizeBytes } > 0)
        }
    }
}
