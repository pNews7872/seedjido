package com.seedjido.golemlab.mixin;

import com.seedjido.golemlab.Recorder;

import net.minecraft.server.MinecraftServer;

import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(MinecraftServer.class)
public abstract class MinecraftServerMixin {
	/** Leaving the world closes the files so nothing is lost. */
	@Inject(method = "stopServer", at = @At("HEAD"))
	private void golemlab$stop(CallbackInfo ci) {
		Recorder.stopAll(null);
		com.seedjido.golemlab.RaidLab.serverStopping();
	}
}
