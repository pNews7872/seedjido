package com.seedjido.golemlab.mixin;

import java.io.File;
import java.util.Arrays;

import com.seedjido.golemlab.client.GolemLabClient;

import net.minecraft.client.KeyMapping;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;

import org.spongepowered.asm.mixin.Final;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Mutable;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Options.class)
public abstract class OptionsMixin {
	@Shadow @Final @Mutable public KeyMapping[] keyMappings;

	@Inject(method = "<init>", at = @At("RETURN"))
	private void golemlab$addKey(Minecraft minecraft, File dir, CallbackInfo ci) {
		KeyMapping[] k = Arrays.copyOf(this.keyMappings, this.keyMappings.length + 1);
		k[k.length - 1] = GolemLabClient.OPEN;
		this.keyMappings = k;
		KeyMapping.resetMapping();
	}
}
